/**
 * Liggeraansluiting op dwarskracht — scharnierende aansluiting van een I-ligger met een
 * korte kopplaat of met dubbele hoekstalen, volgens NEN-EN 1993-1-8 (3.6, 3.7, 3.10, 4.5)
 * en NEN-EN 1993-1-1 (6.2.6) met de Nederlandse nationale bijlage.
 *
 * EN 1993-1-8 geeft de deeltoetsen, niet de opzet van een scharnierende aansluiting. Die
 * opzet volgt de Europese aanbevelingen voor eenvoudige verbindingen, zoals uitgewerkt in
 * de publicatie waartegen het blad is nagerekend (docs/staalverbindingen.md):
 *   - bouten aan het ondersteunende deel: 0,8 op de afschuifweerstand, voor de trek die de
 *     excentriciteit in de bouten geeft;
 *   - plaat of hoekstaal bruto op afschuiving: gedeeld door 1,27, voor de buiging in het
 *     vlak van de plaat;
 *   - boutgroep in het liggerlijf bij hoekstalen: het moment V·z gaat lineair over de
 *     bouten, en de stuik rekent met de verticale en de horizontale component;
 *   - de las aan het lijf is volledig sterk (a ≥ β_w·γ_M2·f_y·t_w/(√2·f_u·γ_M0)), zodat
 *     niet de las maar het lijf of de plaat vervormt.
 * Het blad wijkt daar op één punt van af, aan de veilige kant: de boutgroep rekent ook
 * bij de vergelijking met de stuik met 0,8·F_v,Rd.
 *
 * De handberekeningen staan in scripts/check-staalverbindingen.mjs.
 *
 * Op papier beknopt: invoer in kolommen, per toets een regel en de samenvatting in één
 * tabel. Uitleg staat alleen op het scherm.
 */

export const liggerDwarskracht = `"Liggeraansluiting op dwarskracht — kopplaat of hoekstalen volgens EN 1993-1-8

'<i>Scharnierende aansluiting van een I-ligger aan een kolom of een hoofdligger: een korte kopplaat die aan het lijf is gelast, of twee hoekstalen aan weerszijden van het lijf. Twee verticale boutlijnen in het ondersteunende deel; bij hoekstalen één boutlijn in het liggerlijf. De aansluiting draagt alleen dwarskracht.</i><span class="alleen-scherm"></span>

#hide
kleur(u) = if(u > 1; "#b91c1c"; if(u > 0.9; "#b45309"; "#047857"))
oordeel(u) = if(u ≤ 1; "voldoet"; "voldoet niet")
'Naar boven afgerond: 1,004 staat er als 1,01 en nooit als 1,00.
ru(u) = ceil(u*100)/100
'Tabel 3.1 van EN 1993-1-1 (t ≤ 40 mm) en tabel 4.1: staalsoort | f_u | β_w.
staaltabel = [235; 275; 355; 460 | 360; 430; 490; 540 | 0.8; 0.85; 0.9; 1.0]
#show

# 1. Invoer

@select soort "Aansluiting"
  Korte kopplaat, gelast aan het liggerlijf = 1
  Dubbele hoekstalen, gebout aan het liggerlijf = 2
@end
#if soort ≡ 1
    @svg
    <svg class="alleen-scherm" viewBox="0 0 470 258" style="width:100%; max-width:560px; font-family:sans-serif; font-size:11px;">
      <rect x="16" y="6" width="14" height="234" style="fill:#94a3b8; stroke:#64748b; stroke-width:0.6"/>
      <rect x="30" y="64" width="9" height="120" style="fill:#5eaaa0; stroke:#2f7f73; stroke-width:0.6"/>
      <rect x="39" y="38" width="200" height="172" style="fill:#f1f5f9; stroke:#64748b; stroke-width:0.6"/>
      <rect x="39" y="30" width="200" height="8" style="fill:#94a3b8; stroke:#64748b; stroke-width:0.6"/>
      <rect x="39" y="210" width="200" height="8" style="fill:#94a3b8; stroke:#64748b; stroke-width:0.6"/>
      <path d="M9 84H46M9 124H46M9 164H46" style="stroke:#1e293b; stroke-width:2.6"/>
      <path d="M12 79v10M42 79v10M12 119v10M42 119v10M12 159v10M42 159v10" style="stroke:#1e293b; stroke-width:4"/>
      <path d="M62 64V84M59 64h6M59 84h6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="e_1" x="66" y="78" style="fill:#b45309">e<tspan dy="3" font-size="8">1</tspan></text>
      <path d="M62 84V124M59 84h6M59 124h6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="p_1" x="66" y="108" style="fill:#b45309">p<tspan dy="3" font-size="8">1</tspan></text>
      <path d="M100 64V184M97 64h6M97 184h6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text x="104" y="128" style="fill:#b45309">h<tspan dy="3" font-size="8">p</tspan></text>
      <path d="M214 30V218M211 30h6M211 218h6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="h_b" x="218" y="128" style="fill:#b45309">h<tspan dy="3" font-size="8">b</tspan></text>
      <path d="M150 50v30m-4-7 4 7 4-7" style="stroke:#0f766e; stroke-width:2; fill:none"/>
      <text data-invoer="V_Ed" x="157" y="68" style="fill:#0f766e">V<tspan dy="3" font-size="8">Ed</tspan></text>
      <rect x="320" y="64" width="110" height="120" style="fill:#d5ece8; stroke:#5eaaa0"/>
      <rect x="372" y="30" width="6" height="188" style="fill:#94a3b8; stroke:#64748b; stroke-width:0.6"/>
      <polygon points="351,84 348,89.2 342,89.2 339,84 342,78.8 348,78.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="345" cy="84" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="351,124 348,129.2 342,129.2 339,124 342,118.8 348,118.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="345" cy="124" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="351,164 348,169.2 342,169.2 339,164 342,158.8 348,158.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="345" cy="164" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="411,84 408,89.2 402,89.2 399,84 402,78.8 408,78.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="405" cy="84" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="411,124 408,129.2 402,129.2 399,124 402,118.8 408,118.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="405" cy="124" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="411,164 408,169.2 402,169.2 399,164 402,158.8 408,158.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="405" cy="164" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
      <path d="M345 52H405M345 49v6M405 49v6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="p_3" x="359" y="48" text-anchor="middle" style="fill:#b45309">p<tspan dy="3" font-size="8">3</tspan></text>
      <path d="M405 52H430M405 49v6M430 49v6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="e_2" x="417.5" y="48" text-anchor="middle" style="fill:#b45309">e<tspan dy="3" font-size="8">2</tspan></text>
      <path d="M320 198H430M320 195v6M430 195v6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="b_p" x="352" y="210" text-anchor="middle" style="fill:#b45309">b<tspan dy="3" font-size="8">p</tspan></text>
    </svg>
    @end
#else
    @svg
    <svg class="alleen-scherm" viewBox="0 0 470 258" style="width:100%; max-width:560px; font-family:sans-serif; font-size:11px;">
      <rect x="16" y="6" width="14" height="234" style="fill:#94a3b8; stroke:#64748b; stroke-width:0.6"/>
      <rect x="38" y="38" width="200" height="172" style="fill:#f1f5f9; stroke:#64748b; stroke-width:0.6"/>
      <rect x="38" y="30" width="200" height="8" style="fill:#94a3b8; stroke:#64748b; stroke-width:0.6"/>
      <rect x="38" y="210" width="200" height="8" style="fill:#94a3b8; stroke:#64748b; stroke-width:0.6"/>
      <rect x="30" y="64" width="60" height="120" style="fill:#5eaaa0; fill-opacity:0.55; stroke:#5eaaa0"/>
      <polygon points="70,84 67,89.2 61,89.2 58,84 61,78.8 67,78.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="64" cy="84" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="70,124 67,129.2 61,129.2 58,124 61,118.8 67,118.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="64" cy="124" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="70,164 67,169.2 61,169.2 58,164 61,158.8 67,158.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="64" cy="164" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
      <path d="M30 20H64M30 17v6M64 17v6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="z_e" x="47" y="16" text-anchor="middle" style="fill:#b45309">z<tspan dy="3" font-size="8">e</tspan></text>
      <path d="M38 232H64M38 229v6M64 229v6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="e_2b" x="51" y="244" text-anchor="middle" style="fill:#b45309">e<tspan dy="3" font-size="8">2b</tspan></text>
      <path d="M110 30V84M107 30h6M107 84h6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="e_1b" x="114" y="61" style="fill:#b45309">e<tspan dy="3" font-size="8">1b</tspan></text>
      <path d="M134 64V84M131 64h6M131 84h6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="e_1" x="138" y="78" style="fill:#b45309">e<tspan dy="3" font-size="8">1</tspan></text>
      <path d="M134 84V124M131 84h6M131 124h6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="p_1" x="138" y="108" style="fill:#b45309">p<tspan dy="3" font-size="8">1</tspan></text>
      <path d="M190 50v30m-4-7 4 7 4-7" style="stroke:#0f766e; stroke-width:2; fill:none"/>
      <text data-invoer="V_Ed" x="197" y="68" style="fill:#0f766e">V<tspan dy="3" font-size="8">Ed</tspan></text>
      <rect x="372" y="30" width="6" height="188" style="fill:#94a3b8; stroke:#64748b; stroke-width:0.6"/>
      <rect x="318" y="64" width="54" height="120" style="fill:#d5ece8; stroke:#5eaaa0"/>
      <rect x="378" y="64" width="54" height="120" style="fill:#d5ece8; stroke:#5eaaa0"/>
      <polygon points="346,84 343,89.2 337,89.2 334,84 337,78.8 343,78.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="340" cy="84" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="346,124 343,129.2 337,129.2 334,124 337,118.8 343,118.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="340" cy="124" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="346,164 343,169.2 337,169.2 334,164 337,158.8 343,158.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="340" cy="164" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="416,84 413,89.2 407,89.2 404,84 407,78.8 413,78.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="410" cy="84" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="416,124 413,129.2 407,129.2 404,124 407,118.8 413,118.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="410" cy="124" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="416,164 413,169.2 407,169.2 404,164 407,158.8 413,158.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="410" cy="164" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
      <path d="M318 52H340M318 49v6M340 49v6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="e_2" x="329" y="48" text-anchor="middle" style="fill:#b45309">e<tspan dy="3" font-size="8">2</tspan></text>
      <path d="M446 64V184M443 64h6M443 184h6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text x="450" y="128" style="fill:#b45309">h<tspan dy="3" font-size="8">p</tspan></text>
    </svg>
    @end
#end if

'<h6>Ligger</h6>
h_b = ?{300}*(mm)', hoogte<span class="kolom-3"></span>'
b_b = ?{150}*(mm)', flensbreedte<span class="kolom-3"></span>'
t_w = ?{7.1}*(mm)', lijfdikte<span class="kolom-3"></span>'
t_f = ?{10.7}*(mm)', flensdikte<span class="kolom-3"></span>'
r_b = ?{15}*(mm)', afronding<span class="kolom-3"></span>'
@select staal_b "Staalsoort van de ligger"
  S235 = 235
  S275 = 275
  S355 = 355
  S460 = 460
@end

'<h6>Ondersteunend deel</h6>
t_o = ?{10}*(mm)', dikte<span class="alleen-scherm"> van de flens of het lijf waar de bouten doorheen gaan</span><span class="kolom-2"></span>'
e_2o = ?{0}*(mm)', boutlijn tot de rand<span class="alleen-scherm"> van dat deel, bij een kolomflens; 0 = geen rand in de buurt</span><span class="kolom-2"></span>'
@select staal_o "Staalsoort van het ondersteunende deel"
  S235 = 235
  S275 = 275
  S355 = 355
  S460 = 460
@end

#if soort ≡ 1
    '<h6>Kopplaat</h6>
    b_p = ?{160}*(mm)', breedte<span class="kolom-4"></span>'
    t_p = ?{10}*(mm)', dikte<span class="kolom-4"></span>'
    p_3 = ?{90}*(mm)', h.o.h. boutlijnen<span class="kolom-4"></span>'
    a_w = ?{4}*(mm)', las aan het lijf<span class="alleen-scherm">, keeldoorsnede, aan weerszijden</span><span class="kolom-4"></span>'
    #hide
    e_2 = (b_p - p_3)/2
    z_e = 0 mm
    e_2b = 0 mm
    e_1b = 0 mm
    #show
#else
    '<h6>Hoekstalen</h6>
    t_p = ?{10}*(mm)', dikte<span class="kolom-2"></span>'
    e_2 = ?{40}*(mm)', boutlijn tot de vrije rand van het been<span class="kolom-2"></span>'
    z_e = ?{50}*(mm)', steunvlak tot de boutlijn in het lijf<span class="kolom-2"></span>'
    e_2b = ?{40}*(mm)', boutlijn tot het einde van de ligger<span class="kolom-2"></span>'
    e_1b = ?{70}*(mm)', bovenkant ligger tot de bovenste bout<span class="kolom-2"></span>'
    #hide
    b_p = 0 mm
    p_3 = 0 mm
    a_w = 0 mm
    #show
#end if
@select staal_p "Staalsoort van de kopplaat of de hoekstalen"
  S235 = 235
  S275 = 275
  S355 = 355
  S460 = 460
@end

'<h6>Bouten</h6>
@select bout "Bout"
  M20 = 20
  M12 = 12
  M16 = 16
  M22 = 22
  M24 = 24
  M27 = 27
  M30 = 30
@end
@select klasse "Sterkteklasse"
  8.8 = 88
  4.6 = 46
  5.6 = 56
  6.8 = 68
  10.9 = 109
@end
@select vlak "Afschuifvlak"
  Door de draad = 1
  Door de schacht = 2
@end
d_0 = ?{22}*(mm)', gatdiameter<span class="kolom-3"></span>'
n_1 = ?{3}', bouten per lijn<span class="alleen-scherm">, boven elkaar</span><span class="kolom-3"></span>'
p_1 = ?{70}*(mm)', h.o.h. verticaal<span class="kolom-3"></span>'
e_1 = ?{40}*(mm)', eindafstand<span class="alleen-scherm">: de bovenste en de onderste bout tot de rand van plaat of hoekstaal</span><span class="kolom-3"></span>'

'<h6>Belasting</h6>
V_Ed = ?{120}*(kN)', dwarskracht in de aansluiting, UGT<span class="kolom-2"></span>'

#hide
d_b = bout*(1 mm)
h_p = 2*e_1 + (n_1 - 1)*p_1
ok_ligger = bool(h_b > 0 mm)*bool(b_b > 0 mm)*bool(t_w > 0 mm)*bool(t_f > 0 mm)*bool(r_b ≥ 0 mm)*bool(h_b > 2*(t_f + r_b))
ok_delen = bool(t_o > 0 mm)*bool(t_p > 0 mm)*bool(e_2o ≥ 0 mm)*(1 - bool(e_2o > 0 mm)*bool(e_2o ≤ d_0/2))
ok_bout = bool(d_0 > d_b)*bool(n_1 ≥ 1)*bool(n_1 ≡ round(n_1))*bool(p_1 > d_0)*bool(e_1 > d_0/2)*bool(e_2 > d_0/2)
'Bij hoekstalen ligt het steunvlak voorbij het einde van de ligger: z_e is ten minste e_2b.
ok_soort = if(soort ≡ 1; bool(p_3 > t_w + d_0)*bool(a_w > 0 mm); bool(n_1 ≥ 2)*bool(z_e ≥ e_2b)*bool(e_2b > d_0/2)*bool(e_1b > d_0/2))
'De plaat of het hoekstaal past tussen de afrondingen van de ligger.
ok_inpas = if(soort ≡ 1; bool(h_p ≤ h_b - 2*(t_f + r_b)); bool(e_1b + (n_1 - 1)*p_1 + e_1 ≤ h_b - t_f - r_b)*bool(e_1b - e_1 ≥ t_f + r_b))
'Normale gaten: 1 mm speling bij M12, 2 mm tot en met M24, 3 mm daarboven.
ok_gat = bool(d_0 - d_b ≤ if(bout ≥ 27; 3 mm; if(bout ≥ 16; 2 mm; 1 mm)))
ok_last = bool(V_Ed > 0 kN)
invoer_ok = ok_ligger*ok_delen*ok_bout*ok_gat*ok_soort*ok_inpas*ok_last
#show

#if invoer_ok ≡ 1
    #hide
    g_z = if(soort ≡ 1; t_f + r_b; e_1b - e_1)
    g_e = if(soort ≡ 1; t_p; z_e - e_2b)
    g_W = max(max(b_b; b_p); 2*(z_e + e_2) + t_w) + 120 mm
    g_L = h_b + 150 mm
    #pre
    @3d
    eenheid mm
    camera iso
    hoogte 300
    raster uit
    assen uit
    // het ondersteunende deel, en de ligger vanaf het steunvlak langs x; z = 0 is de bovenkant van de ligger
    doos {{-t_o}} {{-g_W/2}} {{-h_b - 80 mm}} {{t_o}} {{g_W}} {{h_b + 160 mm}} #b6bfcb
    doos {{g_e}} {{-b_b/2}} {{-t_f}} {{g_L}} {{b_b}} {{t_f}} staal
    doos {{g_e}} {{-t_w/2}} {{-h_b + t_f}} {{g_L}} {{t_w}} {{h_b - 2*t_f}} staal
    doos {{g_e}} {{-b_b/2}} {{-h_b}} {{g_L}} {{b_b}} {{t_f}} staal
    #if soort ≡ 1
    doos 0 {{-b_p/2}} {{-g_z - h_p}} {{t_p}} {{b_p}} {{h_p}} #5eaaa0
    #for j = 0 : 1
    buis {{t_p}} {{(2*j - 1)*t_w/2}} {{-g_z - h_p}} {{t_p}} {{(2*j - 1)*t_w/2}} {{-g_z}} {{2.83*a_w}} #0f766e
    #for i = 1 : n_1
    buis {{t_p}} {{(2*j - 1)*p_3/2}} {{-g_z - e_1 - (i - 1)*p_1}} {{t_p + 0.65*d_b}} {{(2*j - 1)*p_3/2}} {{-g_z - e_1 - (i - 1)*p_1}} {{1.7*d_b}} #334155
    buis {{-t_o - 0.8*d_b}} {{(2*j - 1)*p_3/2}} {{-g_z - e_1 - (i - 1)*p_1}} {{-t_o}} {{(2*j - 1)*p_3/2}} {{-g_z - e_1 - (i - 1)*p_1}} {{1.7*d_b}} #334155
    #loop
    #loop
    #else
    #for j = 0 : 1
    doos 0 {{(2*j - 1)*t_w/2}} {{-g_z - h_p}} {{z_e + e_2}} {{(2*j - 1)*t_p}} {{h_p}} #5eaaa0
    doos 0 {{(2*j - 1)*t_w/2}} {{-g_z - h_p}} {{t_p}} {{(2*j - 1)*(z_e + e_2)}} {{h_p}} #5eaaa0
    #for i = 1 : n_1
    buis {{t_p}} {{(2*j - 1)*(t_w/2 + z_e)}} {{-e_1b - (i - 1)*p_1}} {{t_p + 0.65*d_b}} {{(2*j - 1)*(t_w/2 + z_e)}} {{-e_1b - (i - 1)*p_1}} {{1.7*d_b}} #334155
    buis {{-t_o - 0.8*d_b}} {{(2*j - 1)*(t_w/2 + z_e)}} {{-e_1b - (i - 1)*p_1}} {{-t_o}} {{(2*j - 1)*(t_w/2 + z_e)}} {{-e_1b - (i - 1)*p_1}} {{1.7*d_b}} #334155
    #loop
    #loop
    #for i = 1 : n_1
    buis {{z_e}} {{-t_w/2 - t_p - 0.65*d_b}} {{-e_1b - (i - 1)*p_1}} {{z_e}} {{-t_w/2 - t_p}} {{-e_1b - (i - 1)*p_1}} {{1.7*d_b}} #334155
    buis {{z_e}} {{t_w/2 + t_p}} {{-e_1b - (i - 1)*p_1}} {{z_e}} {{t_w/2 + t_p + 0.8*d_b}} {{-e_1b - (i - 1)*p_1}} {{1.7*d_b}} #334155
    #loop
    #end if
    @end
    '<i>De aansluiting in 3D met de ingevoerde maten. Het ondersteunende deel is als plaat getekend; bij hoekstalen is het been aan de ondersteuning even breed getekend als het been aan het lijf. Draai het beeld met de muis.</i>
    #show
    #hide
    γ_M0 = 1.0
    γ_M2 = 1.25
    //@nb γ_M0 6.1(1)
    //@nb γ_M2 2.2(2)
    f_yb = staal_b*(1 N/mm^2)
    f_u,b = hlookup(staaltabel; staal_b; 1; 2)*(1 N/mm^2)
    β_w = hlookup(staaltabel; staal_b; 1; 3)
    β_wp = hlookup(staaltabel; staal_p; 1; 3)
    f_yp = staal_p*(1 N/mm^2)
    f_up = hlookup(staaltabel; staal_p; 1; 2)*(1 N/mm^2)
    f_yo = staal_o*(1 N/mm^2)
    f_uo = hlookup(staaltabel; staal_o; 1; 2)*(1 N/mm^2)
    'Bouttabel: d | A_s (mm²), spanningsdoorsnede.
    bouttabel = [12; 16; 20; 22; 24; 27; 30 | 84.3; 157; 245; 303; 353; 459; 561]
    A_s = hlookup(bouttabel; bout; 1; 2)*(1 mm^2)
    A_b = if(vlak ≡ 1; A_s; π*d_b^2/4)
    f_ub = floor(klasse/10)*100*(1 N/mm^2)
    α_v = if(vlak ≡ 2; 0.6; if(klasse ≡ 109; 0.5; if(klasse ≡ 68; 0.5; 0.6)))
    n_b = 2*n_1
    'Stuik in plaat of hoekstaal aan het ondersteunende deel: de bovenste bout is de eindbout.
    k_1p = if(soort ≡ 1; min(2.8*e_2/d_0 - 1.7; 1.4*p_3/d_0 - 1.7; 2.5); min(2.8*e_2/d_0 - 1.7; 2.5))
    k_o1 = if(soort ≡ 1; min(1.4*p_3/d_0 - 1.7; 2.5); 2.5)
    k_1o = if(e_2o > 0 mm; min(2.8*e_2o/d_0 - 1.7; k_o1); k_o1)
    #show

    # 2. Bouten aan het ondersteunende deel

    f_ub', bout<span class="kolom-2"></span>'
    A_b', bout, in het afschuifvlak<span class="kolom-2"></span>'
    h_p', hoogte plaat of hoekstaal<span class="kolom-2"></span>'
    e_2', randafstand<span class="kolom-2"></span>'
    F_v,Rd = α_v*f_ub*A_b/γ_M2 to kN', tabel 3.4, per afschuifvlak'
    F_v,red = 0.8*F_v,Rd to kN', met 0,8 voor de trek in de bouten<span class="alleen-scherm">, uit de excentriciteit van de aansluiting</span>'
    α_b,e = min(e_1/(3*d_0); f_ub/f_up; 1)', plaat of hoekstaal, bovenste bout'
    #if n_1 > 1
        α_b,i = min(p_1/(3*d_0) - 1/4; f_ub/f_up; 1)', plaat of hoekstaal, overige bouten'
        α_b,o = min(p_1/(3*d_0) - 1/4; f_ub/f_uo; 1)', ondersteunend deel'
    #else
        #hide
        α_b,i = α_b,e
        #show
        α_b,o = min(f_ub/f_uo; 1)', ondersteunend deel'
    #end if
    k_1p', plaat of hoekstaal<span class="alleen-scherm">: de kleinste van 2,8e<sub>2</sub>/d<sub>0</sub> − 1,7, 1,4p<sub>3</sub>/d<sub>0</sub> − 1,7 en 2,5</span><span class="kolom-2"></span>'
    k_1o', ondersteunend deel<span class="kolom-2"></span>'
    F_b,e = k_1p*α_b,e*f_up*d_b*t_p/γ_M2 to kN', stuik plaat of hoekstaal, bovenste bout'
    #if n_1 > 1
        F_b,i = k_1p*α_b,i*f_up*d_b*t_p/γ_M2 to kN', stuik plaat of hoekstaal, overige bouten'
    #else
        #hide
        F_b,i = F_b,e
        #show
    #end if
    F_b,o = k_1o*α_b,o*f_uo*d_b*t_o/γ_M2 to kN', stuik ondersteunend deel'
    #if F_v,red ≥ max(min(F_b,e; F_b,o); min(F_b,i; F_b,o))
        F_Rd = 2*(min(F_b,e; F_b,o) + (n_1 - 1)*min(F_b,i; F_b,o)) to kN', boutgroep, 3.7<span class="alleen-scherm">: de som van de stuikweerstanden, per bout de kleinste van de twee delen</span>'
    #else
        F_Rd = n_b*min(F_v,red; F_b,e; F_b,i; F_b,o) to kN', boutgroep, 3.7<span class="alleen-scherm">: het aantal bouten maal de kleinste weerstand</span>'
    #end if
    UC_bout = V_Ed/F_Rd', bouten aan het ondersteunende deel'

    #if soort ≡ 2
        # 3. Bouten in het liggerlijf

        #hide
        α_hv = min(e_1/(3*d_0); p_1/(3*d_0) - 1/4; f_ub/f_up; 1)
        α_hh = min(e_2/(3*d_0); f_ub/f_up; 1)
        k_hv = min(2.8*e_2/d_0 - 1.7; 2.5)
        k_hh = min(2.8*e_1/d_0 - 1.7; 1.4*p_1/d_0 - 1.7; 2.5)
        α_wv = min(e_1b/(3*d_0); p_1/(3*d_0) - 1/4; f_ub/f_u,b; 1)
        α_wh = min(e_2b/(3*d_0); f_ub/f_u,b; 1)
        k_wv = min(2.8*e_2b/d_0 - 1.7; 2.5)
        k_wh = min(2.8*e_1b/d_0 - 1.7; 1.4*p_1/d_0 - 1.7; 2.5)
        #show
        β_e = 6*z_e/(n_1*(n_1 + 1)*p_1)', horizontale kracht op de buitenste bout, per eenheid V<span class="alleen-scherm">, uit het moment V·z over één boutlijn</span>'
        V_Rd,1 = 2*n_1*F_v,Rd/sqrt(1 + (β_e*n_1)^2) to kN', bouten op afschuiving, dubbelsnedig'
        α_hv'<span class="kolom-4"></span>'
        k_hv'<span class="kolom-4"></span>'
        α_hh'<span class="kolom-4"></span>'
        k_hh'<span class="kolom-4"></span>'
        F_bh,v = k_hv*α_hv*f_up*d_b*t_p/γ_M2 to kN', stuik in een hoekstaal, verticaal'
        F_bh,h = k_hh*α_hh*f_up*d_b*t_p/γ_M2 to kN', stuik in een hoekstaal, horizontaal'
        V_Rd,2 = 2*n_1/sqrt((1/F_bh,v)^2 + (β_e*n_1/F_bh,h)^2) to kN', stuik in de hoekstalen'
        α_wv'<span class="kolom-4"></span>'
        k_wv'<span class="kolom-4"></span>'
        α_wh'<span class="kolom-4"></span>'
        k_wh'<span class="kolom-4"></span>'
        F_bw,v = k_wv*α_wv*f_u,b*d_b*t_w/γ_M2 to kN', stuik in het lijf, verticaal'
        F_bw,h = k_wh*α_wh*f_u,b*d_b*t_w/γ_M2 to kN', stuik in het lijf, horizontaal'
        V_Rd,3 = n_1/sqrt((1/F_bw,v)^2 + (β_e*n_1/F_bw,h)^2) to kN', stuik in het liggerlijf'
        UC_lijfbout = V_Ed/min(V_Rd,1; V_Rd,2; V_Rd,3)', bouten in het liggerlijf'
    #else
        #hide
        UC_lijfbout = 0
        #show
    #end if

    # 4. Kopplaat of hoekstalen op afschuiving

    #hide
    'De trekterm van de blokafscheuring telt half bij hoekstalen en bij een lage kopplaat (h_p < 1,36·p_3).
    k_bt = if(soort ≡ 2; 0.5; if(h_p < 1.36*p_3; if(n_1 > 1; 0.5; 1); 1))
    #show
    V_Rd,g = 2*h_p*t_p*f_yp/(1.27*sqrt(3)*γ_M0) to kN', bruto<span class="alleen-scherm">, gedeeld door 1,27 voor de buiging in het vlak</span>'
    A_v,net = t_p*(h_p - n_1*d_0)', netto, per zijde'
    V_Rd,n = 2*A_v,net*f_up/(sqrt(3)*γ_M2) to kN', netto'
    A_nt = t_p*(e_2 - d_0/2)', blok, op trek'
    A_nv = t_p*(h_p - e_1 - (n_1 - 0.5)*d_0)', blok, op afschuiving'
    k_bt', factor op de trekterm van het blok<span class="alleen-scherm">: de helft bij hoekstalen en bij een lage kopplaat (h<sub>p</sub> kleiner dan 1,36·p<sub>3</sub>)</span>'
    V_Rd,b = 2*(k_bt*f_up*A_nt/γ_M2 + f_yp*A_nv/(sqrt(3)*γ_M0)) to kN', blokafscheuring, 3.10.2'
    #hide
    laag = bool(soort ≡ 1)*bool(h_p < 1.36*p_3)
    #show
    #if laag ≡ 1
        V_Rd,m = 2*(t_p*h_p^2/6)*f_yp/γ_M0/((p_3 - t_w)/2) to kN', buiging in het vlak van de plaat<span class="alleen-scherm">, alleen bij een lage plaat: h<sub>p</sub> kleiner dan 1,36·p<sub>3</sub></span>'
        UC_plaat = V_Ed/min(V_Rd,g; V_Rd,n; V_Rd,b; V_Rd,m)', kopplaat of hoekstalen'
    #else
        UC_plaat = V_Ed/min(V_Rd,g; V_Rd,n; V_Rd,b)', kopplaat of hoekstalen'
    #end if

    # 5. Liggerlijf

    #if soort ≡ 1
        V_Rd,w = h_p*t_w*f_yb/(sqrt(3)*γ_M0) to kN', lijf op afschuiving over de hoogte van de kopplaat<span class="alleen-scherm">, (6.18) van EN 1993-1-1</span>'
        f_uw = min(f_u,b/β_w; f_up/β_wp) to N/mm^2', f<sub>u</sub>/β<sub>w</sub> van het zwakste deel, ligger of kopplaat, 4.5.3.2(6)'
        a_min = γ_M2*f_yb*t_w/(sqrt(2)*f_uw*γ_M0)', las volledig sterk<span class="alleen-scherm">: de dubbele hoeklas is ten minste zo sterk als het lijf</span>'
        UC_lijf = V_Ed/V_Rd,w', liggerlijf'
        UC_las = a_min/a_w', las aan het lijf'
    #else
        #hide
        A_bru = 2*b_b*t_f + (h_b - 2*t_f)*t_w + (4 - π)*r_b^2
        #show
        A_v = A_bru - 2*b_b*t_f + (t_w + 2*r_b)*t_f', afschuifoppervlak, 6.2.6(3) van EN 1993-1-1'
        V_Rd,wg = A_v*f_yb/(sqrt(3)*γ_M0) to kN', bruto'
        V_Rd,wn = (A_v - n_1*d_0*t_w)*f_u,b/(sqrt(3)*γ_M2) to kN', netto'
        A_nt,w = t_w*(e_2b - d_0/2)', blok, op trek'
        A_nv,w = t_w*(e_1b + (n_1 - 1)*p_1 - (n_1 - 0.5)*d_0)', blok, op afschuiving'
        V_Rd,wb = 0.5*f_u,b*A_nt,w/γ_M2 + f_yb*A_nv,w/(sqrt(3)*γ_M0) to kN', blokafscheuring, 3.10.2'
        UC_lijf = V_Ed/min(V_Rd,wg; V_Rd,wn; V_Rd,wb)', liggerlijf'
        #hide
        UC_las = 0
        #show
    #end if

    # 6. Vervorming en afstanden

    #hide
    'Rotatiecapaciteit: de plaat of het ondersteunende deel moet dun genoeg zijn om te vervormen voordat de bouten breken (6.32).
    t_lim(fy) = 0.36*d_b*sqrt(f_ub/fy)
    UC_rot = min(t_p/t_lim(f_yp); t_o/t_lim(f_yo))
    UC_afst = max(1.2*d_0/e_1; 1.2*d_0/e_2; if(n_1 > 1; 2.2*d_0/p_1; 0); if(soort ≡ 1; 2.4*d_0/p_3; max(1.2*d_0/e_2b; 1.2*d_0/e_1b)); if(e_2o > 0 mm; 1.2*d_0/e_2o; 0))
    UC_hoogst = max(UC_bout; UC_lijfbout; UC_plaat; UC_lijf; UC_las; UC_rot; UC_afst)
    #show
    UC_rot', vervormingscapaciteit<span class="alleen-scherm">: de plaat (of het hoekstaal) of het ondersteunende deel niet dikker dan 0,36·d·√(f<sub>ub</sub>/f<sub>y</sub>), (6.32)</span><span class="kolom-2"></span>'
    UC_afst', afstanden<span class="alleen-scherm">: de kleinste uit tabel 3.3</span><span class="kolom-2"></span>'

    # 7. Samenvatting

    '<table style="width:100%; border-collapse:collapse; font-size:0.9em; line-height:1.15;">
    '<tr style="border-bottom:2px solid #374151;"><th style="text-align:left; padding:2px 8px;">Toets</th><th style="text-align:left; padding:2px 8px;">Artikel</th><th style="text-align:right; padding:2px 8px;">UC</th><th style="text-align:left; padding:2px 8px;">Uitkomst</th></tr>
    '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Bouten aan het ondersteunende deel</td><td style="padding:1px 8px;">3.6.1, 3.7</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_bout)'">'ru(UC_bout)'</td><td style="padding:1px 8px; color:'kleur(UC_bout)'">'oordeel(UC_bout)'</td></tr>
    #if soort ≡ 2
        '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Bouten in het liggerlijf</td><td style="padding:1px 8px;">3.6.1</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_lijfbout)'">'ru(UC_lijfbout)'</td><td style="padding:1px 8px; color:'kleur(UC_lijfbout)'">'oordeel(UC_lijfbout)'</td></tr>
        '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Hoekstalen op afschuiving</td><td style="padding:1px 8px;">3.10.2</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_plaat)'">'ru(UC_plaat)'</td><td style="padding:1px 8px; color:'kleur(UC_plaat)'">'oordeel(UC_plaat)'</td></tr>
    #else
        '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Kopplaat op afschuiving</td><td style="padding:1px 8px;">3.10.2</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_plaat)'">'ru(UC_plaat)'</td><td style="padding:1px 8px; color:'kleur(UC_plaat)'">'oordeel(UC_plaat)'</td></tr>
    #end if
    '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Liggerlijf</td><td style="padding:1px 8px;">EN 1993-1-1, 6.2.6</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_lijf)'">'ru(UC_lijf)'</td><td style="padding:1px 8px; color:'kleur(UC_lijf)'">'oordeel(UC_lijf)'</td></tr>
    #if soort ≡ 1
        '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Las aan het lijf, volledig sterk</td><td style="padding:1px 8px;">4.5.3</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_las)'">'ru(UC_las)'</td><td style="padding:1px 8px; color:'kleur(UC_las)'">'oordeel(UC_las)'</td></tr>
    #end if
    '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Vervormingscapaciteit</td><td style="padding:1px 8px;">6.4.2(2)</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_rot)'">'ru(UC_rot)'</td><td style="padding:1px 8px; color:'kleur(UC_rot)'">'oordeel(UC_rot)'</td></tr>
    '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Eind-, rand- en hartafstanden</td><td style="padding:1px 8px;">tabel 3.3</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_afst)'">'ru(UC_afst)'</td><td style="padding:1px 8px; color:'kleur(UC_afst)'">'oordeel(UC_afst)'</td></tr>
    '</table>

    UC_max = ru(UC_hoogst)'<span class="alleen-scherm"></span>'
    UC_max'<span class="alleen-afdruk"></span>'
    #if UC_hoogst > 1
        '<span class="alleen-scherm"><b>Maatgevende UC = 'UC_max'</b></span><span class="oordeel" style="color: red"> > 1.0 → <b>Aansluiting voldoet niet</b></span>
    #else
        '<span class="alleen-scherm"><b>Maatgevende UC = 'UC_max'</b></span><span class="oordeel" style="color: green"> ≤ 1.0 → <b>Aansluiting voldoet</b></span>
    #end if
    'Buiten dit blad: een ligger met een uitsnijding, een aansluiting aan beide zijden van hetzelfde lijf, de afschuiving van het ondersteunende deel zelf, de trekbandkracht (samenhang), normaalkracht in de ligger, vermoeiing en brand.
#else
    # 2. Invoercontrole
    #if ok_ligger ≡ 0
        '<span style="color:#b91c1c">Ongeldig: de maten van de ligger moeten groter zijn dan 0 en samen een I-profiel vormen.</span>
    #end if
    #if ok_delen ≡ 0
        '<span style="color:#b91c1c">Ongeldig: de dikten moeten groter zijn dan 0, en een rand van het ondersteunende deel moet buiten het gat liggen.</span>
    #end if
    #if ok_bout ≡ 0
        '<span style="color:#b91c1c">Ongeldig: het gat moet groter zijn dan de bout, het aantal heel en ten minste 1, en de gaten moeten binnen de plaat of het hoekstaal vallen zonder elkaar te raken.</span>
    #end if
    #if ok_soort ≡ 0
        #if soort ≡ 1
            '<span style="color:#b91c1c">Ongeldig: de boutlijnen moeten naast het lijf vallen en de las moet een keeldoorsnede hebben.</span>
        #else
            '<span style="color:#b91c1c">Ongeldig: hoekstalen vragen ten minste twee bouten boven elkaar, een steunvlak dat niet binnen het einde van de ligger ligt (z<sub>e</sub> ten minste e<sub>2b</sub>) en gaten binnen het lijf.</span>
        #end if
    #end if
    #if ok_inpas ≡ 0
        '<span style="color:#b91c1c">Ongeldig: de kopplaat of de hoekstalen passen niet tussen de afrondingen van de ligger.</span>
    #end if
    #if ok_last ≡ 0
        '<span style="color:#b91c1c">Ongeldig: de dwarskracht moet groter zijn dan 0.</span>
    #end if
    #if ok_gat ≡ 0
        '<span style="color:#b91c1c">Ongeldig: het gat is ruimer dan een normaal gat (1 mm bij M12, 2 mm tot en met M24, 3 mm daarboven). Te ruime gaten en sleufgaten vallen buiten dit blad.</span>
    #end if
    '<span class="oordeel" style="color:#b91c1c"><b>Eindoordeel: ongeldige invoer, niet getoetst</b></span>
#end if
`;
