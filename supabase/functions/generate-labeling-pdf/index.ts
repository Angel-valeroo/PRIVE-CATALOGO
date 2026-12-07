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

// Tipos explícitos para conservar los campos de cada renglón después de ordenar.
// Evitan que TypeScript reduzca las filas a solo clave y categoría.
type SupplierReportRow = {
  perfume_code?: string | null;
  category?: string | null;
  perfume_name?: string | null;
  presentation?: string | null;
  total_quantity?: number | string | null;
  total_samples?: number | string | null;
  internal_breakdown?: string | null;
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
    const qty=Number(row.total_quantity??0);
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
    const { supabase, user } = await userClient(req);
    await assertActiveAdmin(supabase, user.id);
    const { cycle_id, order_ids } = await req.json();
    if (!Array.isArray(order_ids) || !order_ids.length || order_ids.length > 1000 || order_ids.some(id => typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))) return json({error:'Selecciona pedidos válidos'},400);
    if (!cycle_id) return json({ error: "Falta cycle_id" }, 400);

    const [cycleResult, reportResult] = await Promise.all([
      supabase.from("order_cycles").select("name,order_day").eq("id", cycle_id).maybeSingle(),
      supabase.rpc("admin_labeling_report", { p_cycle_id: cycle_id, p_order_ids: order_ids }),
    ]);
    if (cycleResult.error) throw cycleResult.error;
    if (reportResult.error) throw reportResult.error;
    const cycle = cycleResult.data;
    const rows = sortRowsByPerfumeCode<SupplierReportRow>((reportResult.data ?? []) as SupplierReportRow[]);
    if (!cycle) throw new Error("Corte no encontrado");

    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

    // S22 V1.1: A4 vertical; márgenes reducidos, tipografía legible y filas compactas.
    const W=595.28,H=841.89,margin=24;
    const dark=rgb(23/255,24/255,28/255), gold=rgb(201/255,164/255,88/255),
      white=rgb(1,1,1), light=rgb(244/255,241/255,234/255), border=rgb(217/255,212/255,202/255);
    const widths=[50,238,87,96,66];
    const headers=["Cantidad","Perfume","Clave","Presentación","Muestras"];
    const tableW=widths.reduce((a,b)=>a+b,0), tableX=(W-tableW)/2;
    let page:any, y=0, pageNo=0;

    const drawFooter=()=>{
      page.drawText("Generado automáticamente por el Sistema PRIVÉ.",{x:margin,y:20,size:8,font,color:rgb(.4,.4,.4)});
      const t=`Página ${pageNo}`;
      page.drawText(t,{x:W-margin-font.widthOfTextAtSize(t,8),y:20,size:8,font,color:rgb(.4,.4,.4)});
    };

    const drawHeader=()=>{
      const h=29; let x=tableX;
      for(let i=0;i<headers.length;i++){
        page.drawRectangle({x,y:y-h,width:widths[i],height:h,color:dark,borderColor:white,borderWidth:.4});
        const lines=wrapText(headers[i],bold,8.7,widths[i]-8);
        let ty=y-h/2+(lines.length*10.5)/2-8.5;
        for(const line of lines){
          page.drawText(line,{x:centerX(line,x,widths[i],bold,8.7),y:ty,size:8.7,font:bold,color:white});
          ty-=10.5;
        }
        x+=widths[i];
      }
      y-=h;
    };

    const addPage=()=>{
      if(page) drawFooter();
      page=pdf.addPage([W,H]); pageNo++;
      // Cabecera condensada para aprovechar A4 sin repetir un hero de 118 pt.
      page.drawRectangle({x:0,y:H-76,width:W,height:76,color:dark});
      page.drawText("PRIVÉ",{x:margin,y:H-29,size:19,font:bold,color:gold});
      page.drawText("ETIQUETADO PERSONALIZADO - USO INTERNO",{x:margin,y:H-48,size:11,font:bold,color:white});
      const cycleText=String(cycle.name??"");
      page.drawText(cycleText,{x:margin,y:H-65,size:9,font,color:white});
      const dateText=`Fecha: ${cycle.order_day??""}`;
      page.drawText(dateText,{x:W-margin-font.widthOfTextAtSize(dateText,9),y:H-65,size:9,font,color:white});
      y=H-89; drawHeader();
    };

    addPage();
    for(const row of rows){
      const vals=[
        String(Number(row.total_quantity??0)), String(row.perfume_name??""), String(row.perfume_code??""),
        presentationLabel(row.presentation)||"—", String(Number(row.total_samples??0))
      ];
      const wrapped=vals.map((v,i)=>wrapText(v,font,9.3,widths[i]-10));
      const maxLines=Math.max(...wrapped.map(x=>x.length));
      const rowH=Math.max(25,maxLines*11.5+8);
      if(y-rowH<45) addPage();
      let x=tableX;
      for(let i=0;i<wrapped.length;i++){
        page.drawRectangle({x,y:y-rowH,width:widths[i],height:rowH,color:white,borderColor:border,borderWidth:.5});
        let ty=y-rowH/2+(wrapped[i].length*11.5)/2-8.7;
        for(const line of wrapped[i]){
          page.drawText(line,{x:i===1 ? x+5 : centerX(line,x,widths[i],font,9.3),y:ty,size:9.3,font,color:dark});
          ty-=11.5;
        }
        x+=widths[i];
      }
      y-=rowH;
    }

    const totalPerfumes=rows.reduce((s:any,r:any)=>s+Number(r.total_quantity||0),0);
    const totalSamples=rows.reduce((s:any,r:any)=>s+Number(r.total_samples||0),0);
    const genderTotals=countPerfumeGenders(rows);
    const summaryHeight=genderTotals.unassigned?65:49;
    if(y-summaryHeight-10<45) addPage();

    y-=10;
    page.drawRectangle({x:tableX,y:y-summaryHeight,width:tableW,height:summaryHeight,color:light,borderColor:border,borderWidth:.6});
    const totalText=`Total de perfumes: ${totalPerfumes}     ·     Total de muestras: ${totalSamples}`;
    page.drawText(totalText,{x:centerX(totalText,tableX,tableW,bold,11),y:y-19,size:10,font:bold,color:dark});
    const genderText=`Caballero: ${genderTotals.caballero}     ·     Dama: ${genderTotals.dama}`;
    page.drawText(genderText,{x:centerX(genderText,tableX,tableW,bold,10),y:y-35,size:10,font:bold,color:dark});
    if(genderTotals.unassigned){
      const t=`Sin presentación definida: ${genderTotals.unassigned}`;
      page.drawText(t,{x:centerX(t,tableX,tableW,font,9),y:y-51,size:9,font,color:dark});
    }
    drawFooter();

    const pages=pdf.getPages();
    for(let i=0;i<pages.length;i++){
      const p=pages[i], t=`Página ${i+1} de ${pages.length}`;
      p.drawRectangle({x:W-margin-90,y:15,width:90,height:14,color:white});
      p.drawText(t,{x:W-margin-font.widthOfTextAtSize(t,8),y:20,size:8,font,color:rgb(.4,.4,.4)});
    }

    const bytes=await pdf.save();
    return new Response(bytes,{status:200,headers:{...corsHeaders,"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="PRIVE-ETIQUETADO.pdf"'}});
  } catch(error) {
    console.error(error);
    return json({error:"No se pudo generar el PDF de etiquetado",detail:error instanceof Error?error.message:String(error)},500);
  }
});
