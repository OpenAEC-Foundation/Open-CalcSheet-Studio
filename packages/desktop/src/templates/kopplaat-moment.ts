/**
 * Kopplaatverbinding ligger-kolom — geboute momentverbinding van een I-ligger met een
 * kopplaat aan de flens van een onverstijfde I- of H-kolom, volgens de componentenmethode
 * van NEN-EN 1993-1-8 (6.2.6, 6.2.7) met de Nederlandse nationale bijlage.
 *
 * Boutrijen op trek: een rij boven de trekflens (alleen bij een uitstekende kopplaat),
 * een rij direct onder de trekflens en zo nodig een tweede rij daaronder; twee bouten per
 * rij. Per rij en per groep van rijen rekent het blad de componenten:
 *   - kolomflens op buiging en kopplaat op buiging als equivalent T-stuk (tabel 6.2,
 *     vorm 1 volgens methode 1), met de effectieve lengten uit tabel 6.4 en 6.6;
 *   - kolomlijf op trek (6.2.6.3) en liggerlijf op trek (6.2.6.8);
 *   - kolomlijf op afschuiving (6.2.6.1), kolomlijf op druk (6.2.6.2) en liggerflens op
 *     druk (6.2.6.7).
 * De krachten per rij volgen uit 6.2.7.2: van boven naar beneden, elke rij ten hoogste zijn
 * eigen weerstand en wat de groep overlaat, daarna begrensd door druk en afschuiving, en
 * door 6.2.7.2(9).
 *
 * De factor α van figuur 6.11 komt uit de formules die de figuur benaderen (bron in
 * docs/staalverbindingen.md), opgelost met bisectie. De breedte van het kolomlijf op trek
 * is de effectieve lengte van de maatgevende vorm van het T-stuk van de kolomflens.
 *
 * De vergelijking met gepubliceerde rekenvoorbeelden staat in docs/staalverbindingen.md,
 * de handberekeningen in scripts/check-staalverbindingen.mjs.
 *
 * Op papier beknopt: invoer in kolommen, de weerstanden per rij in één tabel en de
 * samenvatting in één tabel. Uitleg staat alleen op het scherm.
 */

export const kopplaatMoment = `"Kopplaatverbinding ligger-kolom — momentverbinding volgens EN 1993-1-8

'<i>Geboute kopplaat van een I-ligger aan de flens van een onverstijfde I- of H-kolom, met twee bouten per rij. Het blad rekent de momentweerstand met de componentenmethode: per boutrij en per groep de kolomflens en de kopplaat op buiging en de lijven op trek, en daarna het kolomlijf op afschuiving en druk en de liggerflens op druk.</i><span class="alleen-scherm"></span>

@svg
<svg class="alleen-scherm" viewBox="0 -8 470 260" style="width:100%; max-width:560px; font-family:sans-serif; font-size:11px;">
  <rect x="8" y="4" width="34" height="228" style="fill:#e2e8f0; stroke:#64748b; stroke-width:0.6"/>
  <rect x="42" y="4" width="10" height="228" style="fill:#94a3b8; stroke:#64748b; stroke-width:0.6"/>
  <rect x="52" y="16" width="9" height="204" style="fill:#5eaaa0; stroke:#2f7f73; stroke-width:0.6"/>
  <rect x="61" y="60" width="190" height="128" style="fill:#f1f5f9; stroke:#64748b; stroke-width:0.6"/>
  <rect x="61" y="52" width="190" height="8" style="fill:#94a3b8; stroke:#64748b; stroke-width:0.6"/>
  <rect x="61" y="188" width="190" height="8" style="fill:#94a3b8; stroke:#64748b; stroke-width:0.6"/>
  <path d="M34 34H70" style="stroke:#1e293b; stroke-width:2.6"/>
  <path d="M36 29v10M68 29v10" style="stroke:#1e293b; stroke-width:4"/>
  <path d="M34 84H70" style="stroke:#1e293b; stroke-width:2.6"/>
  <path d="M36 79v10M68 79v10" style="stroke:#1e293b; stroke-width:4"/>
  <path d="M34 118H70" style="stroke:#1e293b; stroke-width:2.6"/>
  <path d="M36 113v10M68 113v10" style="stroke:#1e293b; stroke-width:4"/>
  <path d="M34 172H70" style="stroke:#1e293b; stroke-width:2.6"/>
  <path d="M36 167v10M68 167v10" style="stroke:#1e293b; stroke-width:4"/>
  <text x="20" y="38" text-anchor="middle" style="fill:#334155">1</text>
  <text x="20" y="88" text-anchor="middle" style="fill:#334155">2</text>
  <text x="20" y="122" text-anchor="middle" style="fill:#334155">3</text>
  <path d="M61 16H110M72 34H110M61 52H110M72 84H110M72 118H110M61 196H86M61 220H86" style="stroke:#cbd5e1; stroke-width:0.7"/>
  <path d="M82 16V34M79 16h6M79 34h6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="e_x" x="86" y="29" style="fill:#b45309">e<tspan dy="3" font-size="8">x</tspan></text>
  <path d="M106 34V52M103 34h6M103 52h6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="x_1" x="110" y="47" style="fill:#b45309">x<tspan dy="3" font-size="8">1</tspan></text>
  <path d="M82 52V84M79 52h6M79 84h6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="x_2" x="86" y="72" style="fill:#b45309">x<tspan dy="3" font-size="8">2</tspan></text>
  <path d="M106 84V118M103 84h6M103 118h6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="p_23" x="110" y="105" style="fill:#b45309">p<tspan dy="3" font-size="8">23</tspan></text>
  <path d="M82 196V220M79 196h6M79 220h6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="u_o" x="86" y="212" style="fill:#b45309">u<tspan dy="3" font-size="8">o</tspan></text>
  <path d="M232 52V196M229 52h6M229 196h6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="h_b" x="236" y="128" style="fill:#b45309">h<tspan dy="3" font-size="8">b</tspan></text>
  <path d="M176 100a26 26 0 1 1 0 48" style="stroke:#0f766e; stroke-width:2; fill:none"/>
  <path d="M170 94l7 6-8 5" style="stroke:#0f766e; stroke-width:2; fill:none"/>
  <text data-invoer="M_Ed" x="182" y="128" style="fill:#0f766e">M<tspan dy="3" font-size="8">Ed</tspan></text>
  <path d="M152 18v24m-4-7 4 7 4-7" style="stroke:#0f766e; stroke-width:2; fill:none"/>
  <text data-invoer="V_Ed" x="159" y="34" style="fill:#0f766e">V<tspan dy="3" font-size="8">Ed</tspan></text>
  <rect x="320" y="16" width="110" height="204" style="fill:#d5ece8; stroke:#5eaaa0"/>
  <rect x="335" y="52" width="80" height="8" style="fill:#94a3b8; stroke:#64748b; stroke-width:0.6"/>
  <rect x="335" y="188" width="80" height="8" style="fill:#94a3b8; stroke:#64748b; stroke-width:0.6"/>
  <rect x="372" y="60" width="6" height="128" style="fill:#94a3b8; stroke:#64748b; stroke-width:0.6"/>
  <polygon points="356,34 353,39.2 347,39.2 344,34 347,28.8 353,28.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="350" cy="34" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="406,34 403,39.2 397,39.2 394,34 397,28.8 403,28.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="400" cy="34" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="356,84 353,89.2 347,89.2 344,84 347,78.8 353,78.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="350" cy="84" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="406,84 403,89.2 397,89.2 394,84 397,78.8 403,78.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="400" cy="84" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="356,118 353,123.2 347,123.2 344,118 347,112.8 353,112.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="350" cy="118" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="406,118 403,123.2 397,123.2 394,118 397,112.8 403,112.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="400" cy="118" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="356,172 353,177.2 347,177.2 344,172 347,166.8 353,166.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="350" cy="172" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="406,172 403,177.2 397,177.2 394,172 397,166.8 403,166.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="400" cy="172" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <path d="M350 6H400M350 3v6M400 3v6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="w_b" x="375" y="2" text-anchor="middle" style="fill:#b45309">w<tspan dy="3" font-size="8">b</tspan></text>
  <path d="M400 6H430M400 3v6M430 3v6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text x="415" y="2" text-anchor="middle" style="fill:#b45309">e<tspan dy="3" font-size="8">p</tspan></text>
  <path d="M320 232H430M320 229v6M430 229v6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="b_p" x="375" y="244" text-anchor="middle" style="fill:#b45309">b<tspan dy="3" font-size="8">p</tspan></text>
</svg>
@end
#hide
kleur(u) = if(u > 1; "#b91c1c"; if(u > 0.9; "#b45309"; "#047857"))
oordeel(u) = if(u ≤ 1; "voldoet"; "voldoet niet")
'Naar boven afgerond: 1,004 staat er als 1,01 en nooit als 1,00.
ru(u) = ceil(u*100)/100
'Tabel 3.1 van EN 1993-1-1 (t ≤ 40 mm) en tabel 4.1: staalsoort | f_u | β_w.
staaltabel = [235; 275; 355; 460 | 360; 430; 490; 540 | 0.8; 0.85; 0.9; 1.0]
#show

# 1. Invoer

'<h6>Ligger</h6>
h_b = ?{360}*(mm)', hoogte<span class="kolom-3"></span>'
b_b = ?{170}*(mm)', flensbreedte<span class="kolom-3"></span>'
t_wb = ?{8}*(mm)', lijfdikte<span class="kolom-3"></span>'
t_fb = ?{12.7}*(mm)', flensdikte<span class="kolom-3"></span>'
r_b = ?{18}*(mm)', afronding<span class="kolom-3"></span>'
@select staal_b "Staalsoort van de ligger"
  S235 = 235
  S275 = 275
  S355 = 355
  S460 = 460
@end

'<h6>Kolom</h6>
h_c = ?{240}*(mm)', hoogte<span class="kolom-3"></span>'
b_c = ?{240}*(mm)', flensbreedte<span class="kolom-3"></span>'
t_wc = ?{10}*(mm)', lijfdikte<span class="kolom-3"></span>'
t_fc = ?{17}*(mm)', flensdikte<span class="kolom-3"></span>'
r_c = ?{21}*(mm)', afronding<span class="kolom-3"></span>'
σ_c = ?{0}*(N/mm^2)', drukspanning lijf<span class="alleen-scherm">: de grootste langsspanning in het kolomlijf door normaalkracht en moment in de kolom; telt boven 0,7·f<sub>y</sub></span><span class="kolom-3"></span>'
@select staal_c "Staalsoort van de kolom"
  S235 = 235
  S275 = 275
  S355 = 355
  S460 = 460
  Andere, eigen waarden = 0
@end
#if staal_c ≡ 0
    f_yc = ?{265}*(N/mm^2)', vloeigrens van de kolom<span class="kolom-2"></span>'
    f_uc = ?{410}*(N/mm^2)', treksterkte van de kolom<span class="kolom-2"></span>'
#else
    #hide
    f_yc = staal_c*(1 N/mm^2)
    f_uc = hlookup(staaltabel; staal_c; 1; 2)*(1 N/mm^2)
    #show
#end if
@select zijden "Aansluiting"
  Enkelzijdig = 1
  Tweezijdig, gelijke en tegengestelde momenten = 0
  Tweezijdig, gelijk gerichte momenten = 2
@end

'<h6>Kopplaat en lassen</h6>
b_p = ?{200}*(mm)', breedte<span class="kolom-3"></span>'
t_p = ?{20}*(mm)', dikte<span class="kolom-3"></span>'
u_o = ?{20}*(mm)', uitstek onder<span class="alleen-scherm">: de kopplaat onder de onderkant van de ligger</span><span class="kolom-3"></span>'
a_f = ?{7}*(mm)', las trekflens<span class="alleen-scherm">, keeldoorsnede</span><span class="kolom-3"></span>'
a_w = ?{4}*(mm)', las lijf<span class="kolom-3"></span>'
a_d = ?{5}*(mm)', las drukflens<span class="kolom-3"></span>'
@select staal_p "Staalsoort van de kopplaat"
  S235 = 235
  S275 = 275
  S355 = 355
  S460 = 460
  Andere, eigen waarden = 0
@end
#if staal_p ≡ 0
    f_yp = ?{265}*(N/mm^2)', vloeigrens van de kopplaat<span class="kolom-2"></span>'
    f_up = ?{410}*(N/mm^2)', treksterkte van de kopplaat<span class="kolom-2"></span>'
#else
    #hide
    f_yp = staal_p*(1 N/mm^2)
    f_up = hlookup(staaltabel; staal_p; 1; 2)*(1 N/mm^2)
    #show
#end if

'<h6>Bouten</h6>
@select bout "Bout"
  M20 = 20
  M16 = 16
  M24 = 24
  M27 = 27
  M30 = 30
@end
@select klasse "Sterkteklasse"
  8.8 = 88
  10.9 = 109
@end
d_0 = ?{22}*(mm)', gatdiameter<span class="kolom-3"></span>'
w_b = ?{100}*(mm)', h.o.h. horizontaal<span class="kolom-3"></span>'
@select uitstek "Kopplaat aan de trekzijde"
  Uitstekend, met een boutrij boven de flens = 1
  Vlak, zonder boutrij boven de flens = 0
@end
#if uitstek ≡ 1
    x_1 = ?{40}*(mm)', rij 1 tot bovenkant flens<span class="kolom-3"></span>'
    e_x = ?{40}*(mm)', rij 1 tot bovenrand plaat<span class="kolom-3"></span>'
#else
    #hide
    x_1 = 0 mm
    e_x = 0 mm
    #show
#end if
x_2 = ?{60}*(mm)', bovenkant flens tot rij 2<span class="kolom-3"></span>'
@select n_onder "Boutrijen op trek onder de flens"
  Twee rijen = 2
  Eén rij = 1
@end
#if n_onder ≡ 2
    p_23 = ?{80}*(mm)', rij 2 tot rij 3<span class="kolom-3"></span>'
#else
    #hide
    p_23 = 0 mm
    #show
#end if
n_s = ?{1}', rijen bij de drukflens<span class="alleen-scherm">, alleen voor de dwarskracht</span><span class="kolom-3"></span>'

'<h6>Belasting, UGT</h6>
M_Ed = ?{100}*(kN*m)', moment in de ligger aan de kolomflens<span class="kolom-2"></span>'
V_Ed = ?{100}*(kN)', dwarskracht<span class="kolom-2"></span>'

#hide
d_b = bout*(1 mm)
r1 = bool(uitstek ≡ 1)
r3 = bool(n_onder ≡ 2)
p_12 = x_1 + x_2
e_c = (b_c - w_b)/2
e_p = (b_p - w_b)/2
m_c = (w_b - t_wc)/2 - 0.8*r_c
m_p = (w_b - t_wb)/2 - 0.8*a_w*sqrt(2)
m_x = x_1 - 0.8*a_f*sqrt(2)
m_2 = x_2 - t_fb - 0.8*a_f*sqrt(2)
h_1 = h_b - t_fb/2 + x_1
h_2 = h_b - t_fb/2 - x_2
h_3 = h_2 - p_23
ok_ligger = bool(h_b > 0 mm)*bool(b_b > 0 mm)*bool(t_wb > 0 mm)*bool(t_fb > 0 mm)*bool(r_b ≥ 0 mm)*bool(h_b > 2*(t_fb + r_b))
ok_kolom = bool(h_c > 0 mm)*bool(b_c > 0 mm)*bool(t_wc > 0 mm)*bool(t_fc > 0 mm)*bool(r_c ≥ 0 mm)*bool(h_c > 2*(t_fc + r_c))*bool(f_yc > 0 N/mm^2)*bool(f_uc ≥ f_yc)*bool(σ_c ≥ 0 N/mm^2)
ok_plaat = bool(b_p ≥ b_b)*bool(t_p > 0 mm)*bool(a_f > 0 mm)*bool(a_w > 0 mm)*bool(a_d > 0 mm)*bool(u_o ≥ 0 mm)*bool(f_yp > 0 N/mm^2)*bool(f_up ≥ f_yp)
ok_bout = bool(d_0 > d_b)*bool(e_c > d_0/2)*bool(e_p > d_0/2)*bool(m_c > 0 mm)*bool(m_p > 0 mm)*bool(m_2 > 0 mm)*bool(n_s ≥ 1)*bool(n_s ≡ round(n_s))
ok_rijen = (1 - r1*(1 - bool(m_x > 0 mm)*bool(e_x > d_0/2)))*(1 - r3*(1 - bool(p_23 > d_0)))*bool(h_3 > h_b/2)
ok_last = bool(M_Ed > 0 kN*m)*bool(V_Ed ≥ 0 kN)
'Normale gaten: 2 mm speling tot en met M24, 3 mm daarboven.
ok_gat = bool(d_0 - d_b ≤ if(bout ≥ 27; 3 mm; 2 mm))
'6.2.6.1(1): de afschuifweerstand van het kolomlijf geldt tot d/t_w = 69ε.
ok_slank = bool((h_c - 2*(t_fc + r_c))/t_wc ≤ 69*sqrt((235 N/mm^2)/f_yc))
invoer_ok = ok_ligger*ok_kolom*ok_plaat*ok_bout*ok_gat*ok_rijen*ok_last*ok_slank
#show

#if invoer_ok ≡ 1
    #hide
    g_t = h_b + x_1 + e_x
    g_L = h_b + 200 mm
    g_n = 1 - bool(zijden ≡ 1)
    g_x(s; u) = -s*h_c + (1 - 2*s)*u
    #pre
    @3d
    eenheid mm
    camera iso
    hoogte 300
    raster uit
    assen uit
    // de kolom: de flenzen haaks op x; z = 0 is de onderkant van de ligger
    doos {{-t_fc}} {{-b_c/2}} {{-u_o - 250 mm}} {{t_fc}} {{b_c}} {{g_t + u_o + 500 mm}} staal
    doos {{-h_c}} {{-b_c/2}} {{-u_o - 250 mm}} {{t_fc}} {{b_c}} {{g_t + u_o + 500 mm}} staal
    doos {{-h_c + t_fc}} {{-t_wc/2}} {{-u_o - 250 mm}} {{h_c - 2*t_fc}} {{t_wc}} {{g_t + u_o + 500 mm}} staal
    // per zijde: kopplaat, ligger, lassen en bouten; s = 1 is de tweede ligger bij een tweezijdige aansluiting
    #for s = 0 : g_n
    doos {{g_x(s; 0 mm)}} {{-b_p/2}} {{-u_o}} {{(1 - 2*s)*t_p}} {{b_p}} {{g_t + u_o}} #5eaaa0
    doos {{g_x(s; t_p)}} {{-b_b/2}} {{h_b - t_fb}} {{(1 - 2*s)*g_L}} {{b_b}} {{t_fb}} staal
    doos {{g_x(s; t_p)}} {{-t_wb/2}} {{t_fb}} {{(1 - 2*s)*g_L}} {{t_wb}} {{h_b - 2*t_fb}} staal
    doos {{g_x(s; t_p)}} {{-b_b/2}} 0 {{(1 - 2*s)*g_L}} {{b_b}} {{t_fb}} staal
    buis {{g_x(s; t_p)}} {{-b_b/2}} {{h_b}} {{g_x(s; t_p)}} {{b_b/2}} {{h_b}} {{2.83*a_f}} #0f766e
    buis {{g_x(s; t_p)}} {{-b_b/2}} 0 {{g_x(s; t_p)}} {{b_b/2}} 0 {{2.83*a_d}} #0f766e
    #for j = 0 : 1
    buis {{g_x(s; t_p)}} {{(2*j - 1)*t_wb/2}} {{t_fb}} {{g_x(s; t_p)}} {{(2*j - 1)*t_wb/2}} {{h_b - t_fb}} {{2.83*a_w}} #0f766e
    #if uitstek ≡ 1
    buis {{g_x(s; t_p)}} {{(2*j - 1)*w_b/2}} {{h_b + x_1}} {{g_x(s; t_p + 0.65*d_b)}} {{(2*j - 1)*w_b/2}} {{h_b + x_1}} {{1.7*d_b}} #334155
    buis {{g_x(s; -t_fc - 0.8*d_b)}} {{(2*j - 1)*w_b/2}} {{h_b + x_1}} {{g_x(s; -t_fc)}} {{(2*j - 1)*w_b/2}} {{h_b + x_1}} {{1.7*d_b}} #334155
    #end if
    buis {{g_x(s; t_p)}} {{(2*j - 1)*w_b/2}} {{h_b - x_2}} {{g_x(s; t_p + 0.65*d_b)}} {{(2*j - 1)*w_b/2}} {{h_b - x_2}} {{1.7*d_b}} #334155
    buis {{g_x(s; -t_fc - 0.8*d_b)}} {{(2*j - 1)*w_b/2}} {{h_b - x_2}} {{g_x(s; -t_fc)}} {{(2*j - 1)*w_b/2}} {{h_b - x_2}} {{1.7*d_b}} #334155
    #if n_onder ≡ 2
    buis {{g_x(s; t_p)}} {{(2*j - 1)*w_b/2}} {{h_b - x_2 - p_23}} {{g_x(s; t_p + 0.65*d_b)}} {{(2*j - 1)*w_b/2}} {{h_b - x_2 - p_23}} {{1.7*d_b}} #334155
    buis {{g_x(s; -t_fc - 0.8*d_b)}} {{(2*j - 1)*w_b/2}} {{h_b - x_2 - p_23}} {{g_x(s; -t_fc)}} {{(2*j - 1)*w_b/2}} {{h_b - x_2 - p_23}} {{1.7*d_b}} #334155
    #end if
    #for k = 1 : n_s
    buis {{g_x(s; t_p)}} {{(2*j - 1)*w_b/2}} {{x_2 + (k - 1)*3.5*d_0}} {{g_x(s; t_p + 0.65*d_b)}} {{(2*j - 1)*w_b/2}} {{x_2 + (k - 1)*3.5*d_0}} {{1.7*d_b}} #334155
    buis {{g_x(s; -t_fc - 0.8*d_b)}} {{(2*j - 1)*w_b/2}} {{x_2 + (k - 1)*3.5*d_0}} {{g_x(s; -t_fc)}} {{(2*j - 1)*w_b/2}} {{x_2 + (k - 1)*3.5*d_0}} {{1.7*d_b}} #334155
    #loop
    #loop
    #loop
    @end
    '<i>De verbinding in 3D met de ingevoerde maten. De plaats van de boutrijen bij de drukflens is niet ingevoerd en is aangenomen. Draai het beeld met de muis.</i>
    #show
    #hide
    γ_M0 = 1.0
    γ_M1 = 1.0
    γ_M2 = 1.25
    //@nb γ_M0 6.1(1)
    //@nb γ_M1 6.1(1)
    //@nb γ_M2 2.2(2)
    E_s = 210000 N/mm^2
    f_yb = staal_b*(1 N/mm^2)
    f_u,b = hlookup(staaltabel; staal_b; 1; 2)*(1 N/mm^2)
    'Bouttabel: d | A_s (mm²), spanningsdoorsnede.
    bouttabel = [16; 20; 24; 27; 30 | 157; 245; 353; 459; 561]
    A_s = hlookup(bouttabel; bout; 1; 2)*(1 mm^2)
    'Gemiddelde van de sleutelwijdte en de maat over de hoeken van kop of moer: d | d_m (mm).
    kopmaat = [16; 20; 24; 27; 30 | 25.9; 32.3; 38.8; 44.2; 49.6]
    d_m = hlookup(kopmaat; bout; 1; 2)*(1 mm)
    f_ub = floor(klasse/10)*100*(1 N/mm^2)
    β_t = zijden
    'Afschuifoppervlak van de kolom, 6.2.6(3) van EN 1993-1-1, uit de maten.
    A_c = 2*b_c*t_fc + (h_c - 2*t_fc)*t_wc + (4 - π)*r_c^2
    d_wc = h_c - 2*(t_fc + r_c)
    'Figuur 6.11: de krommen voor een vaste α, opgelost naar α met bisectie tussen 4,45 en 8.
    λs1(x) = 1.25/(x - 2.75)
    λs2(x) = x*λs1(x)/2
    λ_1 = m_p/(m_p + e_p)
    λ_2 = m_2/(m_p + e_p)
    λk(x) = λs1(x) + (1 - λs1(x))*(max(λs2(x) - λ_2; 0)/λs2(x))^(0.185*x^1.785)
    α_lo = 4.45
    α_hi = 8
    #for i = 1 : 40
    α_mi = (α_lo + α_hi)/2
    α_gr = bool(λk(α_mi) > λ_1)
    α_lo = if(α_gr ≡ 1; α_mi; α_lo)
    α_hi = if(α_gr ≡ 1; α_hi; α_mi)
    #loop
    'Het T-stuk van tabel 6.2: vorm 1 (methode 1), vorm 2 en vorm 3.
    Mpl(l; tt; fy) = 0.25*l*tt^2*fy/γ_M0
    FT1(l; tt; fy; mm) = 4*Mpl(l; tt; fy)/mm
    FT2(l; tt; fy; mm; nn; Ft) = (2*Mpl(l; tt; fy) + nn*Ft)/(mm + nn)
    FT(l1; l2; tt; fy; mm; nn; Ft) = min(FT1(l1; tt; fy; mm); FT2(l2; tt; fy; mm; nn; Ft); Ft)
    'Kolomlijf op trek en druk: ω uit tabel 6.3.
    ω(b) = if(β_t ≡ 0; 1; if(β_t ≡ 1; 1/sqrt(1 + 1.3*(b*t_wc/A_vc)^2); 1/sqrt(1 + 5.2*(b*t_wc/A_vc)^2)))
    Fwc(b) = ω(b)*b*t_wc*f_yc/γ_M0
    'De breedte van het kolomlijf op trek: de effectieve lengte van de maatgevende vorm.
    bwc(l1; l2; Ft) = if(FT2(l2; t_fc; f_yc; m_c; n_c; Ft) ≤ FT1(l1; t_fc; f_yc; m_c); l2; l1)
    kn(F) = round(F/(1 kN))
    #show

    # 2. Maten van de T-stukken

    #hide
    A_vc = A_c - 2*b_c*t_fc + (t_wc + 2*r_c)*t_fc
    n_c = min(e_c; e_p; 1.25*m_c)
    n_p = min(e_p; e_c; 1.25*m_p)
    n_x = min(e_x; 1.25*m_x)
    α = (α_lo + α_hi)/2
    #show
    m_c', kolomflens: bout tot afronding<span class="alleen-scherm">, m = (w − t<sub>wc</sub>)/2 − 0,8r<sub>c</sub></span><span class="kolom-2"></span>'
    e_c', kolomflens: bout tot rand<span class="kolom-2"></span>'
    n_c', kolomflens: n<span class="alleen-scherm">, de kleinste van e<sub>min</sub> en 1,25m</span><span class="kolom-2"></span>'
    m_p', kopplaat: bout tot las lijf<span class="alleen-scherm">, m = (w − t<sub>wb</sub>)/2 − 0,8a<sub>w</sub>√2</span><span class="kolom-2"></span>'
    e_p', kopplaat: bout tot rand<span class="kolom-2"></span>'
    n_p', kopplaat: n<span class="kolom-2"></span>'
    #if uitstek ≡ 1
        m_x', rij 1: bout tot las flens<span class="kolom-2"></span>'
        n_x', rij 1: n<span class="kolom-2"></span>'
    #end if
    m_2', rij 2: bout tot las flens<span class="kolom-2"></span>'
    λ_1', figuur 6.11<span class="kolom-3"></span>'
    λ_2', figuur 6.11<span class="kolom-3"></span>'
    α', figuur 6.11<span class="alleen-scherm">, uit de formules die de figuur benaderen</span><span class="kolom-3"></span>'
    F_t,b = 0.9*f_ub*A_s/γ_M2 to kN', bout op trek, tabel 3.4'
    B_p,Rd = 0.6*π*d_m*min(t_p*f_up; t_fc*f_uc)/γ_M2 to kN', doorponsen van kopplaat of kolomflens, tabel 3.4<span class="alleen-scherm">, met d<sub>m</sub> het gemiddelde van sleutelwijdte en hoekmaat van de boutkop</span>'
    F_t,Rd = min(F_t,b; B_p,Rd) to kN', per bout'

    # 3. Effectieve lengten

    l_c,cp = 2*π*m_c', kolomflens, een rij, cirkelvormig<span class="alleen-scherm">, tabel 6.4</span>'
    l_c,nc = 4*m_c + 1.25*e_c', kolomflens, een rij, overig'
    #if uitstek ≡ 1
        l_p1,cp = min(2*π*m_x; π*m_x + w_b; π*m_x + 2*e_p)', kopplaat rij 1, cirkelvormig<span class="alleen-scherm">, tabel 6.6, buiten de trekflens</span>'
        l_p1,nc = min(4*m_x + 1.25*e_x; e_p + 2*m_x + 0.625*e_x; 0.5*b_p; 0.5*w_b + 2*m_x + 0.625*e_x)', kopplaat rij 1, overig'
    #else
        #hide
        l_p1,cp = 1 mm
        l_p1,nc = 1 mm
        #show
    #end if
    l_p2,cp = 2*π*m_p', kopplaat rij 2 en 3, cirkelvormig'
    l_p2,nc = α*m_p', kopplaat rij 2, overig'
    #if n_onder ≡ 2
        l_p3,nc = 4*m_p + 1.25*e_p', kopplaat rij 3, overig'
        l_p23,nc = p_23 + α*m_p', kopplaat rij 2 en 3 samen, overig'
    #else
        #hide
        l_p3,nc = 4*m_p + 1.25*e_p
        l_p23,nc = p_23 + α*m_p
        #show
    #end if
    '<i>In een groep telt de kolomflens 4m + 1,25e plus de afstand tussen de buitenste rijen van de groep, en cirkelvormig 2πm plus twee maal die afstand. In de kopplaat is dat voor rij 2 en 3 samen 2πm plus twee maal de afstand.</i><span class="alleen-scherm"></span>
    #hide
    'Dezelfde lengten onder korte namen, met de groepen van tabel 6.4 en 6.6.
    lc_cp = l_c,cp
    lc_nc = l_c,nc
    lc12_cp = lc_cp + 2*p_12
    lc12_nc = lc_nc + p_12
    lc23_cp = lc_cp + 2*p_23
    lc23_nc = lc_nc + p_23
    lc13_cp = lc_cp + 2*(p_12 + p_23)
    lc13_nc = lc_nc + p_12 + p_23
    lp1_cp = l_p1,cp
    lp1_nc = l_p1,nc
    lp2_cp = l_p2,cp
    lp2_nc = l_p2,nc
    lp3_cp = l_p2,cp
    lp3_nc = l_p3,nc
    lp23_cp = l_p2,cp + 2*p_23
    lp23_nc = l_p23,nc
    #show

    # 4. Weerstand per boutrij en per groep

    #hide
    'Een rij apart: kolomflens, kolomlijf op trek, kopplaat, liggerlijf op trek.
    F_fc = FT(min(lc_cp; lc_nc); lc_nc; t_fc; f_yc; m_c; n_c; 2*F_t,Rd)
    F_wc = Fwc(bwc(min(lc_cp; lc_nc); lc_nc; 2*F_t,Rd))
    F_p1 = if(r1 ≡ 1; FT(min(lp1_cp; lp1_nc); lp1_nc; t_p; f_yp; m_x; n_x; 2*F_t,Rd); 0 kN)
    F_p2 = FT(min(lp2_cp; lp2_nc); lp2_nc; t_p; f_yp; m_p; n_p; 2*F_t,Rd)
    F_p3 = FT(min(lp3_cp; lp3_nc); lp3_nc; t_p; f_yp; m_p; n_p; 2*F_t,Rd)
    F_wb2 = min(lp2_cp; lp2_nc)*t_wb*f_yb/γ_M0
    F_wb3 = min(lp3_cp; lp3_nc)*t_wb*f_yb/γ_M0
    'Groepen: rij 1 en 2 (alleen de kolom), rij 2 en 3, rij 1 tot en met 3 (alleen de kolom).
    G12_fc = FT(min(lc12_cp; lc12_nc); lc12_nc; t_fc; f_yc; m_c; n_c; 4*F_t,Rd)
    G12_wc = Fwc(bwc(min(lc12_cp; lc12_nc); lc12_nc; 4*F_t,Rd))
    G23_fc = FT(min(lc23_cp; lc23_nc); lc23_nc; t_fc; f_yc; m_c; n_c; 4*F_t,Rd)
    G23_wc = Fwc(bwc(min(lc23_cp; lc23_nc); lc23_nc; 4*F_t,Rd))
    G23_p = FT(min(lp23_cp; lp23_nc); lp23_nc; t_p; f_yp; m_p; n_p; 4*F_t,Rd)
    G23_wb = min(lp23_cp; lp23_nc)*t_wb*f_yb/γ_M0
    G13_fc = FT(min(lc13_cp; lc13_nc); lc13_nc; t_fc; f_yc; m_c; n_c; 6*F_t,Rd)
    G13_wc = Fwc(bwc(min(lc13_cp; lc13_nc); lc13_nc; 6*F_t,Rd))
    'Van boven naar beneden: elke rij ten hoogste wat hij zelf kan en wat de groepen overlaten (6.2.7.2(6) tot (8)).
    F_1 = if(r1 ≡ 1; min(F_fc; F_wc; F_p1); 0 kN)
    F_2 = max(min(F_fc; F_wc; F_p2; F_wb2; if(r1 ≡ 1; min(G12_fc; G12_wc) - F_1; F_fc)); 0 kN)
    F_3a = min(F_fc; F_wc; F_p3; F_wb3; min(G23_fc; G23_wc; G23_p; G23_wb) - F_2; if(r1 ≡ 1; min(G13_fc; G13_wc) - F_1 - F_2; F_fc))
    F_3 = if(r3 ≡ 1; max(F_3a; 0 kN); 0 kN)
    #show
    '<table style="width:100%; border-collapse:collapse; font-size:0.9em; line-height:1.15;">
    '<tr style="border-bottom:2px solid #374151;"><th style="text-align:left; padding:2px 8px;">Weerstand in kN</th><th style="text-align:right; padding:2px 8px;">Kolomflens</th><th style="text-align:right; padding:2px 8px;">Kolomlijf trek</th><th style="text-align:right; padding:2px 8px;">Kopplaat</th><th style="text-align:right; padding:2px 8px;">Liggerlijf trek</th><th style="text-align:right; padding:2px 8px;">Rij</th></tr>
    #if uitstek ≡ 1
        '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Rij 1</td><td style="padding:1px 8px; text-align:right;">'kn(F_fc)'</td><td style="padding:1px 8px; text-align:right;">'kn(F_wc)'</td><td style="padding:1px 8px; text-align:right;">'kn(F_p1)'</td><td style="padding:1px 8px; text-align:right;">—</td><td style="padding:1px 8px; text-align:right; font-weight:700;">'kn(F_1)'</td></tr>
    #end if
    '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Rij 2</td><td style="padding:1px 8px; text-align:right;">'kn(F_fc)'</td><td style="padding:1px 8px; text-align:right;">'kn(F_wc)'</td><td style="padding:1px 8px; text-align:right;">'kn(F_p2)'</td><td style="padding:1px 8px; text-align:right;">'kn(F_wb2)'</td><td style="padding:1px 8px; text-align:right; font-weight:700;">'kn(F_2)'</td></tr>
    #if n_onder ≡ 2
        '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Rij 3</td><td style="padding:1px 8px; text-align:right;">'kn(F_fc)'</td><td style="padding:1px 8px; text-align:right;">'kn(F_wc)'</td><td style="padding:1px 8px; text-align:right;">'kn(F_p3)'</td><td style="padding:1px 8px; text-align:right;">'kn(F_wb3)'</td><td style="padding:1px 8px; text-align:right; font-weight:700;">'kn(F_3)'</td></tr>
    #end if
    #if uitstek ≡ 1
        '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Groep rij 1 en 2</td><td style="padding:1px 8px; text-align:right;">'kn(G12_fc)'</td><td style="padding:1px 8px; text-align:right;">'kn(G12_wc)'</td><td style="padding:1px 8px; text-align:right;">—</td><td style="padding:1px 8px; text-align:right;">—</td><td style="padding:1px 8px; text-align:right; font-weight:700;"></td></tr>
    #end if
    #if n_onder ≡ 2
        '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Groep rij 2 en 3</td><td style="padding:1px 8px; text-align:right;">'kn(G23_fc)'</td><td style="padding:1px 8px; text-align:right;">'kn(G23_wc)'</td><td style="padding:1px 8px; text-align:right;">'kn(G23_p)'</td><td style="padding:1px 8px; text-align:right;">'kn(G23_wb)'</td><td style="padding:1px 8px; text-align:right; font-weight:700;"></td></tr>
        #if uitstek ≡ 1
            '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Groep rij 1, 2 en 3</td><td style="padding:1px 8px; text-align:right;">'kn(G13_fc)'</td><td style="padding:1px 8px; text-align:right;">'kn(G13_wc)'</td><td style="padding:1px 8px; text-align:right;">—</td><td style="padding:1px 8px; text-align:right;">—</td><td style="padding:1px 8px; text-align:right; font-weight:700;"></td></tr>
        #end if
    #end if
    '</table>
    '<i>De kolomflens en de kopplaat zijn T-stukken volgens tabel 6.2: de kleinste van vorm 1 (4M<sub>pl,1</sub>/m), vorm 2 ((2M<sub>pl,2</sub> + n·ΣF<sub>t,Rd</sub>)/(m + n)) en vorm 3 (ΣF<sub>t,Rd</sub>). De liggerflens scheidt rij 1 van rij 2: in de kopplaat vormen die geen groep. In de laatste kolom staat wat de rij kan dragen: de kleinste van zijn eigen componenten en wat de groepen overlaten na de rijen erboven (6.2.7.2(6) tot (8)).</i><span class="alleen-scherm"></span>
    #hide
    F_r1 = F_1 to kN
    F_r2 = F_2 to kN
    F_r3 = F_3 to kN
    #show

    # 5. Druk en afschuiving

    #hide
    k_wc = if(σ_c ≤ 0.7*f_yc; 1; max(1.7 - σ_c/f_yc; 0))
    #show
    f_yb', ligger<span class="kolom-3"></span>'
    f_yc', kolom<span class="kolom-3"></span>'
    f_yp', kopplaat<span class="kolom-3"></span>'
    A_vc', afschuifoppervlak kolom<span class="alleen-scherm">, 6.2.6(3) van EN 1993-1-1, uit de maten</span><span class="kolom-2"></span>'
    s_p = t_p + min(t_p; max(u_o - a_d*sqrt(2); 0 mm))', spreiding door de kopplaat<span class="alleen-scherm">, 6.2.6.2(1): t<sub>p</sub> tot 2t<sub>p</sub>, naar het uitstek onder de flens</span>'
    b_eff,c = t_fb + 2*sqrt(2)*a_d + 5*(t_fc + r_c) + s_p', kolomlijf op druk, breedte, (6.11)'
    #hide
    ω_c = ω(b_eff,c)
    λ_p = 0.932*sqrt(b_eff,c*d_wc*f_yc/(E_s*t_wc^2))
    ρ_c = if(λ_p ≤ 0.72; 1; (λ_p - 0.2)/λ_p^2)
    #show
    ω_c', tabel 6.3<span class="kolom-4"></span>'
    k_wc', 6.2.6.2(2)<span class="kolom-4"></span>'
    λ_p', (6.13c)<span class="kolom-4"></span>'
    ρ_c', (6.13)<span class="kolom-4"></span>'
    F_c,wc = ω_c*k_wc*ρ_c*b_eff,c*t_wc*f_yc/γ_M1 to kN', kolomlijf op druk, (6.9)'
    W_pl,b = b_b*t_fb*(h_b - t_fb) + t_wb*(h_b - 2*t_fb)^2/4 + (4 - π)*r_b^2*(h_b/2 - t_fb - 0.2234*r_b) to cm^3', ligger, uit de maten<span class="alleen-scherm"></span>'
    W_pl,b', ligger, uit de maten<span class="alleen-afdruk"></span>'
    #hide
    'Het lijf van de ligger op afschuiving, zonder de afrondingen (veilige kant): boven de helft daarvan daalt M_c,Rd.
    V_pl,b = (h_b - 2*t_fb)*t_wb*f_yb/(sqrt(3)*γ_M0) to kN
    #show
    #if V_Ed > 0.5*V_pl,b
        V_pl,b', lijf van de ligger op afschuiving<span class="kolom-2"></span>'
        ρ_b = min((2*V_Ed/V_pl,b - 1)^2; 1)', (6.29) van EN 1993-1-1<span class="kolom-2"></span>'
        M_c,Rd = (W_pl,b - ρ_b*t_wb*(h_b - 2*t_fb)^2/4)*f_yb/γ_M0 to kN*m', ligger, verlaagd voor de dwarskracht, (6.30) van EN 1993-1-1'
    #else
        M_c,Rd = W_pl,b*f_yb/γ_M0 to kN*m', ligger, (6.13) van EN 1993-1-1<span class="alleen-scherm">, voor een doorsnede van klasse 1 of 2</span>'
    #end if
    #if h_b > 600 mm
        F_c,fb = min(M_c,Rd/(h_b - t_fb); b_b*t_fb*f_yb/(0.8*γ_M0)) to kN', liggerflens en lijf op druk, (6.21)<span class="alleen-scherm">; bij een ligger hoger dan 600 mm draagt het lijf ten hoogste 20 % bij (6.2.6.7(1))</span>'
    #else
        F_c,fb = M_c,Rd/(h_b - t_fb) to kN', liggerflens en lijf op druk, (6.21)'
    #end if
    #if zijden ≡ 0
        '<i>Gelijke en tegengestelde momenten: β = 0, het kolomlijf krijgt geen afschuiving uit de verbinding en ω = 1.</i><span class="alleen-scherm"></span>
        F_gl = min(F_c,wc; F_c,fb) to kN', grens voor de som van de rijen, 6.2.7.2(7)'
    #else if zijden ≡ 1
        V_wp,Rd = 0.9*f_yc*A_vc/(sqrt(3)*γ_M0) to kN', kolomlijf op afschuiving, (6.7), β = 1'
        F_gl = min(V_wp,Rd; F_c,wc; F_c,fb) to kN', grens voor de som van de rijen, 6.2.7.2(7)'
    #else
        V_wp,Rd = 0.9*f_yc*A_vc/(sqrt(3)*γ_M0) to kN', kolomlijf op afschuiving, (6.7), β = 2'
        F_gl = min(V_wp,Rd/2; F_c,wc; F_c,fb) to kN', grens voor de som van de rijen, 6.2.7.2(7)'
    #end if

    # 6. Momentweerstand

    #if uitstek ≡ 1
        F_t1,Rd = min(F_r1; F_gl) to kN', rij 1'
    #else
        #hide
        F_t1,Rd = 0 kN
        #show
    #end if
    F_t2,Rd = max(min(F_r2; F_gl - F_t1,Rd); 0 kN) to kN', rij 2'
    #if n_onder ≡ 2
        F_t3,Rd = max(min(F_r3; F_gl - F_t1,Rd - F_t2,Rd); 0 kN) to kN', rij 3'
    #else
        #hide
        F_t3,Rd = 0 kN
        #show
    #end if
    #if F_t1,Rd > 1.9*F_t,Rd
        F_t2,Rd = min(F_t2,Rd; F_t1,Rd*h_2/h_1) to kN', rij 2, begrensd door rij 1, 6.2.7.2(9)'
        #if n_onder ≡ 2
            F_t3,Rd = min(F_t3,Rd; F_t1,Rd*h_3/h_1) to kN', rij 3, begrensd door rij 1, 6.2.7.2(9)'
        #end if
    #end if
    #if F_t2,Rd > 1.9*F_t,Rd
        #if n_onder ≡ 2
            F_t3,Rd = min(F_t3,Rd; F_t2,Rd*h_3/h_2) to kN', rij 3, begrensd door rij 2, 6.2.7.2(9)'
        #end if
    #end if
    #if uitstek ≡ 1
        h_1', arm rij 1<span class="alleen-scherm">, tot het hart van de drukflens</span><span class="kolom-3"></span>'
    #end if
    h_2', arm rij 2<span class="kolom-3"></span>'
    #if n_onder ≡ 2
        h_3', arm rij 3<span class="kolom-3"></span>'
    #end if
    M_j,Rd = F_t1,Rd*h_1 + F_t2,Rd*h_2 + F_t3,Rd*h_3 to kN*m', (6.25)'
    UC_M = M_Ed/M_j,Rd', moment'

    # 7. Dwarskracht en lassen

    #hide
    α_v = if(klasse ≡ 109; 0.5; 0.6)
    k_1 = min(2.8*min(e_p; e_c)/d_0 - 1.7; 1.4*w_b/d_0 - 1.7; 2.5)
    α_d = if(r3 ≡ 1; min(p_23/(3*d_0) - 1/4; 1); 1)
    α_b,p = min(α_d; f_ub/f_up; 1)
    α_b,c = min(α_d; f_ub/f_uc; 1)
    'Een rij die geen trek draagt, telt volledig mee voor de dwarskracht.
    n_t = r1*bool(F_t1,Rd > 0 kN) + bool(F_t2,Rd > 0 kN) + r3*bool(F_t3,Rd > 0 kN)
    n_v = n_s + r1 + 1 + r3 - n_t
    β_w = hlookup(staaltabel; staal_b; 1; 3)
    'Bij een eigen staalsoort van de kopplaat de hoogste β_w van tabel 4.1 (veilige kant).
    #if staal_p ≡ 0
        β_wp = 1.0
    #else
        β_wp = hlookup(staaltabel; staal_p; 1; 3)
    #end if
    #show
    F_v,Rd = α_v*f_ub*A_s/γ_M2 to kN', bout op afschuiving, tabel 3.4'
    k_1', tabel 3.4<span class="kolom-3"></span>'
    α_b,p', kopplaat<span class="kolom-3"></span>'
    α_b,c', kolomflens<span class="kolom-3"></span>'
    F_b,p = k_1*α_b,p*f_up*d_b*t_p/γ_M2 to kN', stuik in de kopplaat'
    F_b,c = k_1*α_b,c*f_uc*d_b*t_fc/γ_M2 to kN', stuik in de kolomflens'
    n_v', rijen zonder trek<span class="kolom-2"></span>'
    n_t', rijen op trek<span class="kolom-2"></span>'
    V_Rd = (2*n_v + 2*n_t*0.4/1.4)*min(F_v,Rd; F_b,p; F_b,c) to kN', dwarskracht<span class="alleen-scherm">: de rijen zonder trek volledig, de bouten op trek voor 0,4/1,4 (tabel 3.4)</span>'
    #if V_Ed > 0 kN
        UC_V = V_Ed/V_Rd', dwarskracht'
    #else
        #hide
        UC_V = 0
        #show
    #end if
    f_uw = min(f_u,b/β_w; f_up/β_wp) to N/mm^2', f<sub>u</sub>/β<sub>w</sub> van het zwakste deel, ligger of kopplaat, 4.5.3.2(6)'
    l_w,f = 2*b_b - t_wb - 2*r_b', laslengte om de trekflens'
    F_w,f = a_f*f_uw/(sqrt(2)*γ_M2)*l_w,f to kN', lassen van de trekflens, dwars belast, 4.5.3.2'
    UC_lf = (F_t1,Rd + F_t2,Rd)/F_w,f', lassen trekflens tegen de kracht van rij 1 en 2'
    a_min = γ_M2*f_yb*t_wb/(sqrt(2)*f_uw*γ_M0)', las lijf volledig sterk<span class="alleen-scherm"> in de trekzone</span>'
    l_w,w = h_b - 2*(t_fb + r_b)', laslengte van het lijf'
    F_w,w = 2*a_w*l_w,w*f_uw/(sqrt(3)*γ_M2) to kN', lassen van het lijf op afschuiving, 4.5.3.3'
    UC_lw = max(a_min/a_w; V_Ed/F_w,w)', las lijf'
    #hide
    UC_hoogst = max(UC_M; UC_V; UC_lf; UC_lw; max(1.2*d_0/e_p; 1.2*d_0/e_c; 2.4*d_0/w_b; if(r1 ≡ 1; 1.2*d_0/e_x; 0); if(r3 ≡ 1; 2.2*d_0/p_23; 0)))
    #show
    UC_afst = max(1.2*d_0/e_p; 1.2*d_0/e_c; 2.4*d_0/w_b; if(r1 ≡ 1; 1.2*d_0/e_x; 0); if(r3 ≡ 1; 2.2*d_0/p_23; 0))', afstanden<span class="alleen-scherm">: de kleinste uit tabel 3.3</span><span class="alleen-scherm"></span>'

    # 8. Samenvatting

    '<table style="width:100%; border-collapse:collapse; font-size:0.9em; line-height:1.15;">
    '<tr style="border-bottom:2px solid #374151;"><th style="text-align:left; padding:2px 8px;">Toets</th><th style="text-align:left; padding:2px 8px;">Artikel</th><th style="text-align:right; padding:2px 8px;">UC</th><th style="text-align:left; padding:2px 8px;">Uitkomst</th></tr>
    '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Momentweerstand</td><td style="padding:1px 8px;">6.2.7.2</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_M)'">'ru(UC_M)'</td><td style="padding:1px 8px; color:'kleur(UC_M)'">'oordeel(UC_M)'</td></tr>
    #if V_Ed > 0 kN
        '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Dwarskracht in de bouten</td><td style="padding:1px 8px;">tabel 3.4</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_V)'">'ru(UC_V)'</td><td style="padding:1px 8px; color:'kleur(UC_V)'">'oordeel(UC_V)'</td></tr>
    #else
        '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Dwarskracht in de bouten</td><td style="padding:1px 8px;">tabel 3.4</td><td style="padding:1px 8px; text-align:right;">—</td><td style="padding:1px 8px; color:#64748b;">niet van toepassing<span class="alleen-scherm">, geen dwarskracht</span></td></tr>
    #end if
    '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Lassen van de trekflens</td><td style="padding:1px 8px;">4.5.3, 6.2.3</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_lf)'">'ru(UC_lf)'</td><td style="padding:1px 8px; color:'kleur(UC_lf)'">'oordeel(UC_lf)'</td></tr>
    '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Lassen van het lijf</td><td style="padding:1px 8px;">4.5.3, 6.2.3</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_lw)'">'ru(UC_lw)'</td><td style="padding:1px 8px; color:'kleur(UC_lw)'">'oordeel(UC_lw)'</td></tr>
    '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Rand- en hartafstanden</td><td style="padding:1px 8px;">tabel 3.3</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_afst)'">'ru(UC_afst)'</td><td style="padding:1px 8px; color:'kleur(UC_afst)'">'oordeel(UC_afst)'</td></tr>
    '</table>

    UC_max = ru(UC_hoogst)'<span class="alleen-scherm"></span>'
    UC_max'<span class="alleen-afdruk"></span>'
    #if UC_hoogst > 1
        '<span class="alleen-scherm"><b>Maatgevende UC = 'UC_max'</b></span><span class="oordeel" style="color: red"> > 1.0 → <b>Verbinding voldoet niet</b></span>
    #else
        '<span class="alleen-scherm"><b>Maatgevende UC = 'UC_max'</b></span><span class="oordeel" style="color: green"> ≤ 1.0 → <b>Verbinding voldoet</b></span>
    #end if
    'Buiten dit blad: de stijfheid en de classificatie van de verbinding, verstijvingen en lijfplaten in de kolom, een kolom die vlak boven de verbinding eindigt, meer dan drie boutrijen op trek, normaalkracht in de ligger (meer dan 5 % van N<sub>pl,Rd</sub>), de doorsnedeklasse van de ligger, de sterkte van de las van de drukflens, vermoeiing en brand.
#else
    # 2. Invoercontrole
    #if ok_ligger ≡ 0
        '<span style="color:#b91c1c">Ongeldig: de maten van de ligger moeten groter zijn dan 0 en samen een I-profiel vormen.</span>
    #end if
    #if ok_kolom ≡ 0
        '<span style="color:#b91c1c">Ongeldig: de maten van de kolom moeten groter zijn dan 0 en samen een I-profiel vormen, met een treksterkte die niet kleiner is dan de vloeigrens.</span>
    #end if
    #if ok_plaat ≡ 0
        '<span style="color:#b91c1c">Ongeldig: de kopplaat is ten minste zo breed als de liggerflens, de dikte en de lassen moeten een maat hebben, en de treksterkte is niet kleiner dan de vloeigrens.</span>
    #end if
    #if ok_bout ≡ 0
        '<span style="color:#b91c1c">Ongeldig: het gat moet groter zijn dan de bout, en de bouten moeten naast het lijf en de afronding, onder de las van de flens en binnen kolomflens en kopplaat vallen.</span>
    #end if
    #if ok_rijen ≡ 0
        '<span style="color:#b91c1c">Ongeldig: de rij boven de flens moet boven de las en binnen de plaat liggen, de rijen mogen elkaar niet raken en de onderste rij op trek moet boven het midden van de ligger liggen.</span>
    #end if
    #if ok_last ≡ 0
        '<span style="color:#b91c1c">Ongeldig: het moment moet groter zijn dan 0 en de dwarskracht mag niet negatief zijn.</span>
    #end if
    #if ok_slank ≡ 0
        '<span style="color:#b91c1c">Ongeldig: het kolomlijf is slanker dan d/t<sub>w</sub> = 69ε; daarvoor geldt 6.2.6.1 niet.</span>
    #end if
    #if ok_gat ≡ 0
        '<span style="color:#b91c1c">Ongeldig: het gat is ruimer dan een normaal gat (2 mm tot en met M24, 3 mm daarboven). Te ruime gaten en sleufgaten vallen buiten dit blad.</span>
    #end if
    '<span class="oordeel" style="color:#b91c1c"><b>Eindoordeel: ongeldige invoer, niet getoetst</b></span>
#end if
`;
