import { createClient } from "npm:@supabase/supabase-js@2";
import XLSX from "npm:xlsx-js-style@1.2.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function presentationLabel(value: string | null | undefined) {
  if (value === "caballero") return "Caballero";
  if (value === "dama") return "Dama";
  return "";
}

// Mantiene todos los campos del pedido individual después de ordenar.
type IndividualReportRow = {
  item_id?: string | null;
  perfume_code?: string | null;
  category?: string | null;
  perfume_name?: string | null;
  presentation?: string | null;
  quantity?: number | string | null;
  sample_quantity?: number | string | null;
  customer_note?: string | null;
  folio?: string | null;
  user_alias?: string | null;
  user_name?: string | null;
  cycle_name?: string | null;
  confirmed_at?: string | null;
};

// S22: orden de surtido del almacén, igual en todos los PDF y Excel.
// Primero CP, después DP y por último UP; dentro de cada grupo, clave numérica
// ascendente (incluidos los segmentos de claves como CP025-15).
function sortRowsByPerfumeCode<T extends { perfume_code?: string | null; category?: string | null }>(rows: T[]): T[] {
  const collator = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
  const rank: Record<string, number> = { CP: 0, DP: 1, UP: 2 };
  const categoryRank: Record<string, number> = { caballero: 0, dama: 1, unisex: 2 };
  const normalize = (row: T) => String(row.perfume_code ?? "").trim().toUpperCase();
  const group = (row: T) => {
    const prefix = normalize(row).match(/^(CP|DP|UP)/)?.[1];
    return prefix ? rank[prefix] : (categoryRank[String(row.category ?? "").toLowerCase()] ?? 3);
  };
  const numberPart = (row: T) => normalize(row).replace(/^(CP|DP|UP)/, "").replace(/^[\s_-]+/, "");
  return [...rows].sort((a, b) => {
    const byGroup = group(a) - group(b);
    if (byGroup) return byGroup;
    const aCode = numberPart(a), bCode = numberPart(b);
    if (!aCode) return bCode ? 1 : 0;
    if (!bCode) return -1;
    return collator.compare(aCode, bCode);
  });
}

// ── S35 · destino por partida (bloque idéntico en PDF y Excel individuales) ──
// Un solo pedido y folio; solo se separa la presentación de sus renglones.
type S35Destination = "regular" | "fayuca_restock" | "fayuca_extra";
type S35Section<T> = { destination: S35Destination; label: string; rows: T[]; perfumes: number; samples: number };
const S35_LABELS: Record<S35Destination, string> = {
  regular: "Pedido habitual",
  fayuca_restock: "Fayuca · Resurtido",
  fayuca_extra: "Fayuca · Stock extra",
};

// null = S35 no está instalado. Cualquier otra falla se propaga: no se emite un
// documento final cuyo destino por partida no pudo comprobarse.
async function s35LoadDestinations(supabase: any, orderId: string): Promise<Map<string, S35Destination> | null> {
  const { data, error } = await supabase.rpc("s35_my_order_destinations", { p_order_id: orderId });
  if (error) {
    if (error.code === "PGRST202" || error.code === "42883") {
      const probe = await supabase.from("s35_order_lines").select("order_item_id").limit(1);
      if (probe.error?.code === "PGRST205" || probe.error?.code === "42P01") return null;
    }
    throw new Error("S35: no se pudo comprobar el destino de las partidas; el documento no se generó");
  }
  const destinations = new Map<string, S35Destination>();
  for (const row of data ?? []) {
    if (!Object.hasOwn(S35_LABELS, row.destination) || destinations.has(row.order_item_id)) {
      throw new Error("S35: destino de partida desconocido o repetido; el documento no se generó");
    }
    destinations.set(row.order_item_id, row.destination as S35Destination);
  }
  return destinations;
}

// null = sin partidas de Fayuca: el documento conserva el formato de siempre.
// Las filas ya vienen en orden S22 y lo conservan dentro de cada sección.
function s35Sections<T extends { item_id?: string | null; quantity?: number | string | null; sample_quantity?: number | string | null }>(
  rows: T[], destinations: Map<string, S35Destination> | null,
): S35Section<T>[] | null {
  if (!destinations) return null;
  const grouped: Record<S35Destination, T[]> = { regular: [], fayuca_restock: [], fayuca_extra: [] };
  for (const row of rows) {
    const destination = destinations.get(String(row.item_id ?? ""));
    if (!destination) throw new Error("S35: hay una partida sin destino identificado; el documento no se generó");
    grouped[destination].push(row);
  }
  if (!grouped.fayuca_restock.length && !grouped.fayuca_extra.length) return null;
  return (Object.keys(S35_LABELS) as S35Destination[]).filter(d => grouped[d].length).map(destination => ({
    destination, label: S35_LABELS[destination], rows: grouped[destination],
    perfumes: grouped[destination].reduce((sum, row) => sum + Number(row.quantity || 0), 0),
    samples: grouped[destination].reduce((sum, row) => sum + Number(row.sample_quantity || 0), 0),
  }));
}
// ── fin S35 ──

async function userClient(req: Request) {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) throw new Error("Falta sesión de usuario");
  const token = authHeader.replace("Bearer ", "").trim();
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!url || !key) throw new Error("Faltan variables de entorno de Supabase");
  const supabase = createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: { user }, error } = await supabase.auth.getUser(token);
  if (error || !user) throw new Error("Sesión inválida o expirada");
  return { supabase, user };
}

async function assertActiveAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase
    .from("profiles")
    .select("role,status")
    .eq("id", userId)
    .maybeSingle();
  if (error || !data || data.role !== "admin" || data.status !== "active") {
    throw new Error("Acceso exclusivo para administrador");
  }
}


Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  try {
    const { supabase } = await userClient(req);
    const { order_id } = await req.json();
    if (!order_id) return json({ error: "Falta order_id" }, 400);

    const { data: rawRows, error } = await supabase.rpc("get_confirmed_order_report", { p_order_id: order_id });
    if (error) throw error;
    if (!rawRows?.length) return json({ error: "Pedido no encontrado, no confirmado o sin permiso" }, 404);
    const rows = sortRowsByPerfumeCode<IndividualReportRow>(rawRows as IndividualReportRow[]);
    const sections = s35Sections(rows, await s35LoadDestinations(supabase, order_id));

    const first=rows[0];
    const generatedAt = new Intl.DateTimeFormat("es-MX", {
      timeZone:"America/Mexico_City",year:"numeric",month:"2-digit",day:"2-digit"
    }).format(new Date());
    const totalPerfumes=rows.reduce((s:any,r:any)=>s+Number(r.quantity||0),0);
    const totalSamples=rows.reduce((s:any,r:any)=>s+Number(r.sample_quantity||0),0);

    const data:any[][]=[
      ["PRIVÉ","","","","",""],
      ["PEDIDO INDIVIDUAL CONFIRMADO","","","","",""],
      [],
      ["Folio",first.folio??"","","","",""],
      ["Revendedor",first.user_alias||first.user_name||"","","","",""],
      ["Corte",first.cycle_name??"","","","",""],
      ["Fecha de generación",generatedAt,"","","",""],
      [],
      ["Cantidad","Perfume","Clave","Presentación","Muestras 10 ml","Nota / Cliente"]
    ];
    const sectionRows=new Set<number>();
    for(const section of sections??[{label:"",rows,perfumes:0,samples:0}]){
      if(sections){
        sectionRows.add(data.length);
        data.push([`${section.label} · Perfumes: ${section.perfumes} · Muestras: ${section.samples}`,"","","","",""]);
      }
      for(const r of section.rows) data.push([
        Number(r.quantity||0),r.perfume_name??"",r.perfume_code??"",
        presentationLabel(r.presentation)||"—",Number(r.sample_quantity||0),r.customer_note??""
      ]);
    }
    data.push([]);
    data.push([`Total de perfumes: ${totalPerfumes}`,"","",`Total de muestras: ${totalSamples}`,"",""]);

    const ws=XLSX.utils.aoa_to_sheet(data);
    ws["!cols"]=[{wch:10},{wch:25},{wch:14},{wch:15},{wch:12},{wch:25}];
    ws["!merges"]=[
      XLSX.utils.decode_range("A1:F1"),XLSX.utils.decode_range("A2:F2"),
      XLSX.utils.decode_range("B4:F4"),XLSX.utils.decode_range("B5:F5"),
      XLSX.utils.decode_range("B6:F6"),XLSX.utils.decode_range("B7:F7")
    ];
    const dark="17181C",gold="C9A458",white="FFFFFF",light="F4F1EA",border="D9D4CA";
    const centered={horizontal:"center",vertical:"center",wrapText:true};
    for(let c=0;c<6;c++) for(let r=0;r<2;r++){
      const a=XLSX.utils.encode_cell({r,c}); if(!ws[a]) ws[a]={t:"s",v:""};
      ws[a].s={fill:{fgColor:{rgb:dark}},alignment:centered};
    }
    ws["A1"].s={font:{bold:true,color:{rgb:gold},sz:22},fill:{fgColor:{rgb:dark}},alignment:centered};
    ws["A2"].s={font:{bold:true,color:{rgb:white},sz:15},fill:{fgColor:{rgb:dark}},alignment:centered};
    for(let r=3;r<=6;r++){
      const a=XLSX.utils.encode_cell({r,c:0});
      ws[a].s={font:{bold:true,color:{rgb:white},sz:12},fill:{fgColor:{rgb:dark}},alignment:centered};
      for(let c=1;c<6;c++){
        const b=XLSX.utils.encode_cell({r,c}); if(!ws[b]) ws[b]={t:"s",v:""};
        ws[b].s={font:{color:{rgb:dark},sz:12},fill:{fgColor:{rgb:light}},alignment:centered};
      }
    }
    for(let c=0;c<6;c++){
      const a=XLSX.utils.encode_cell({r:8,c});
      if(ws[a]) ws[a].s={font:{bold:true,color:{rgb:white},sz:12},fill:{fgColor:{rgb:dark}},alignment:centered};
    }
    const range=XLSX.utils.decode_range(ws["!ref"]||"A1:A1");
    for(let r=9;r<=range.e.r;r++) for(let c=0;c<6;c++){
      const a=XLSX.utils.encode_cell({r,c}); if(!ws[a]) continue;
      ws[a].s={font:{bold:r===range.e.r,color:{rgb:dark},sz:12},
        fill:{fgColor:{rgb:r===range.e.r?light:"FFFFFF"}},alignment:centered,
        border:{bottom:{style:"thin",color:{rgb:border}}}};
    }
    for(const r of sectionRows){
      ws["!merges"].push({s:{r,c:0},e:{r,c:5}});
      for(let c=0;c<6;c++) ws[XLSX.utils.encode_cell({r,c})].s={
        font:{bold:true,color:{rgb:dark},sz:12},fill:{fgColor:{rgb:gold}},alignment:centered};
    }
    // Vista en Excel sin alterar datos. Impresión A4 vertical ajustada al ancho de una hoja.
    ws["!pageSetup"]={paperSize:9,orientation:"portrait",fitToWidth:1,fitToHeight:0};
    ws["!pageMargins"]={left:0.20,right:0.20,top:0.32,bottom:0.32,header:0.12,footer:0.12};

    const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,"Pedido");
    const buffer=XLSX.write(wb,{bookType:"xlsx",type:"array"});
    return new Response(buffer,{
      status:200,
      headers:{...corsHeaders,
        "Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition":'attachment; filename="PRIVE-PEDIDO-INDIVIDUAL.xlsx"'}
    });
  } catch(error) {
    console.error(error);
    return json({error:"No se pudo generar el Excel individual",detail:error instanceof Error?error.message:String(error)},500);
  }
});
