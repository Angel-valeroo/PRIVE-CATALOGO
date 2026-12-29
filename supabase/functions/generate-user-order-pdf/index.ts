import { createClient } from "npm:@supabase/supabase-js@2";
import { PDFDocument, StandardFonts, rgb } from "npm:pdf-lib@1.17.1";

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

function countPerfumeGenders(rows: Array<{perfume_code?: string | null; category?: string | null; presentation?: string | null; quantity?: number | string | null; total_quantity?: number | string | null}>) {
  let caballero=0, dama=0, unassigned=0;
  for(const row of rows){
    const qty=Number(row.quantity??0);
    const prefix=String(row.perfume_code??"").trim().toUpperCase().slice(0,2);
    const category=String(row.category??"").trim().toLowerCase();
    const presentation=String(row.presentation??"").trim().toLowerCase();
    const group=prefix==="CP"?"caballero":prefix==="DP"?"dama":prefix==="UP"?"unisex":category;
    const gender=group==="unisex"?presentation:group;
    if(gender==="caballero")caballero+=qty;
    else if(gender==="dama")dama+=qty;
    else unassigned+=qty;
  }
  return {caballero,dama,unassigned};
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


function wrapText(text: string, font: any, size: number, maxWidth: number) {
  const words = String(text ?? "").split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) current = candidate;
    else {
      if (current) lines.push(current);
      current = "";
      for (const char of word) {
        if (current && font.widthOfTextAtSize(current + char, size) > maxWidth) {
          lines.push(current);
          current = char;
        } else current += char;
      }
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

function centerX(text: string, x: number, width: number, font: any, size: number) {
  return x + Math.max(0, (width - font.widthOfTextAtSize(text, size)) / 2);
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
    const pdf=await PDFDocument.create();
    const font=await pdf.embedFont(StandardFonts.Helvetica);
    const bold=await pdf.embedFont(StandardFonts.HelveticaBold);
    // S22 V1.1: A4 vertical; márgenes reducidos, tipografía legible y filas compactas.
    const W=595.28,H=841.89,margin=22;
    const dark=rgb(23/255,24/255,28/255),gold=rgb(201/255,164/255,88/255),white=rgb(1,1,1),
      light=rgb(244/255,241/255,234/255),border=rgb(217/255,212/255,202/255);

    const widths=[45,169,80,77,54,123];
    const headers=["Cantidad","Perfume","Clave","Presentación","Muestras","Nota / Cliente"];
    const tableW=widths.reduce((a,b)=>a+b,0),tableX=(W-tableW)/2;
    let page:any,y=0,pageNo=0;

    const generatedAt=new Intl.DateTimeFormat("es-MX",{timeZone:"America/Mexico_City",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());

    const footer=()=>{
      page.drawText("Generado automáticamente por el Sistema PRIVÉ.",{x:margin,y:20,size:8,font,color:rgb(.4,.4,.4)});
      const t=`Página ${pageNo}`; page.drawText(t,{x:W-margin-font.widthOfTextAtSize(t,8),y:20,size:8,font,color:rgb(.4,.4,.4)});
    };

    const tableHeader=()=>{
      const h=30;let x=tableX;
      for(let i=0;i<headers.length;i++){
        page.drawRectangle({x,y:y-h,width:widths[i],height:h,color:dark,borderColor:white,borderWidth:.4});
        const lines=wrapText(headers[i],bold,8.7,widths[i]-8);
        let ty=y-h/2+(lines.length*10.5)/2-8.5;
        for(const line of lines){
          page.drawText(line,{x:centerX(line,x,widths[i],bold,8.7),y:ty,size:8.7,font:bold,color:white}); ty-=10.5;
        }
        x+=widths[i];
      }
      y-=h;
    };

    const addPage=(firstPage=false)=>{
      if(page) footer();
      page=pdf.addPage([W,H]);pageNo++;
      page.drawRectangle({x:0,y:H-76,width:W,height:76,color:dark});
      page.drawText("PRIVÉ",{x:margin,y:H-29,size:19,font:bold,color:gold});
      page.drawText("PEDIDO INDIVIDUAL CONFIRMADO",{x:margin,y:H-48,size:11,font:bold,color:white});
      page.drawText(`Folio: ${first.folio??""}`,{x:margin,y:H-65,size:9,font,color:white});
      const date=`Generado: ${generatedAt}`;
      page.drawText(date,{x:W-margin-font.widthOfTextAtSize(date,9),y:H-65,size:9,font,color:white});
      y=H-88;

      if(firstPage){
        const info=[
          ["Revendedor",first.user_alias||first.user_name||""],
          ["Corte",first.cycle_name||""],
          ["Fecha de confirmación", first.confirmed_at ? new Intl.DateTimeFormat("es-MX",{timeZone:"America/Mexico_City",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"}).format(new Date(first.confirmed_at)) : ""]
        ];
        for(const [label,value] of info){
          const h=23;
          page.drawRectangle({x:tableX,y:y-h,width:105,height:h,color:dark,borderColor:border,borderWidth:.4});
          page.drawRectangle({x:tableX+105,y:y-h,width:tableW-105,height:h,color:light,borderColor:border,borderWidth:.4});
          page.drawText(label,{x:centerX(label,tableX,105,bold,8.4),y:y-15,size:8.4,font:bold,color:white});
          const lines=wrapText(value,font,9,tableW-115);
          page.drawText(lines[0]||"",{x:centerX(lines[0]||"",tableX+105,tableW-105,font,9),y:y-15,size:9,font,color:dark});
          y-=h;
        }
        y-=8;
      }
      tableHeader();
    };

    addPage(true);
    const sectionBand=(section:{label:string;perfumes:number;samples:number},continued=false)=>{
      const h=22;
      const t=`${section.label}${continued?" (continuación)":""} · Perfumes: ${section.perfumes} · Muestras: ${section.samples}`;
      page.drawRectangle({x:tableX,y:y-h,width:tableW,height:h,color:gold,borderColor:border,borderWidth:.5});
      page.drawText(t,{x:centerX(t,tableX,tableW,bold,9.5),y:y-14.5,size:9.5,font:bold,color:dark});
      y-=h;
    };
    for(const section of sections??[{label:"",rows,perfumes:0,samples:0}]){
      for(const [index,row] of section.rows.entries()){
        const vals=[
          String(Number(row.quantity||0)),String(row.perfume_name||""),String(row.perfume_code||""),
          presentationLabel(row.presentation)||"—",String(Number(row.sample_quantity||0)),String(row.customer_note||"")
        ];
        const wrapped=vals.map((v,i)=>wrapText(v,font,9,widths[i]-9));
        const maxLines=Math.max(...wrapped.map(a=>a.length));
        const rowH=Math.max(25,maxLines*11.2+8);
        // La franja nunca queda sola al pie: se reserva junto con su primer renglón.
        const opensSection=sections!==null&&index===0;
        if(y-rowH-(opensSection?22:0)<45){
          addPage(false);
          if(sections&&!opensSection) sectionBand(section,true);
        }
        if(opensSection) sectionBand(section);
        let x=tableX;
        for(let i=0;i<wrapped.length;i++){
          page.drawRectangle({x,y:y-rowH,width:widths[i],height:rowH,color:white,borderColor:border,borderWidth:.5});
          let ty=y-rowH/2+(wrapped[i].length*11.2)/2-8.2;
          for(const line of wrapped[i]){
            page.drawText(line,{x:(i===1||i===5) ? x+4.5 : centerX(line,x,widths[i],font,9),y:ty,size:9,font,color:dark});ty-=11.2;
          }
          x+=widths[i];
        }
        y-=rowH;
      }
    }

    const totalPerfumes=rows.reduce((s:any,r:any)=>s+Number(r.quantity||0),0);
    const totalSamples=rows.reduce((s:any,r:any)=>s+Number(r.sample_quantity||0),0);
    const genderTotals=countPerfumeGenders(rows);
    const summaryHeight=genderTotals.unassigned?65:49;
    if(y-summaryHeight-10<45) addPage(false);

    y-=10;
    page.drawRectangle({x:tableX,y:y-summaryHeight,width:tableW,height:summaryHeight,color:light,borderColor:border,borderWidth:.6});
    const total=`Total de perfumes: ${totalPerfumes}     ·     Total de muestras: ${totalSamples}`;
    page.drawText(total,{x:centerX(total,tableX,tableW,bold,11),y:y-19,size:10,font:bold,color:dark});
    const genderText=`Caballero: ${genderTotals.caballero}     ·     Dama: ${genderTotals.dama}`;
    page.drawText(genderText,{x:centerX(genderText,tableX,tableW,bold,10),y:y-35,size:10,font:bold,color:dark});
    if(genderTotals.unassigned){
      const t=`Sin presentación definida: ${genderTotals.unassigned}`;
      page.drawText(t,{x:centerX(t,tableX,tableW,font,9),y:y-51,size:9,font,color:dark});
    }
    footer();

    const pages=pdf.getPages();
    for(let i=0;i<pages.length;i++){
      const p=pages[i],t=`Página ${i+1} de ${pages.length}`;
      p.drawRectangle({x:W-margin-90,y:15,width:90,height:14,color:white});
      p.drawText(t,{x:W-margin-font.widthOfTextAtSize(t,8),y:20,size:8,font,color:rgb(.4,.4,.4)});
    }

    const bytes=await pdf.save();
    return new Response(bytes,{status:200,headers:{...corsHeaders,"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="PRIVE-PEDIDO-INDIVIDUAL.pdf"'}});
  } catch(error) {
    console.error(error);
    return json({error:"No se pudo generar el PDF individual",detail:error instanceof Error?error.message:String(error)},500);
  }
});
