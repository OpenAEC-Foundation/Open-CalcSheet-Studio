/**
 * Kolomvoetplaat — voetplaat van een I- of H-kolom op een betonnen fundering, met een
 * rij ankers aan weerszijden buiten de flenzen, volgens NEN-EN 1993-1-8 (6.2.2, 6.2.5,
 * 6.2.6.11, 6.2.8) en NEN-EN 1992-1-1 (6.7) met de Nederlandse nationale bijlagen.
 *
 * Het model is dat van 6.2.8: een drukpunt onder het hart van de drukflens (equivalent
 * T-stuk op druk, met f_jd en de uitkraging c) en een trekpunt in de ankerrij (T-stuk van
 * de voetplaat op buiging en de ankers op trek). De krachten in die twee punten volgen
 * uit het evenwicht met N_Ed en M_Ed, met de hefboomsarm z = z_T + z_C; dat is tabel 6.7
 * anders opgeschreven. Zonder moment en met druk geldt 6.2.8.2: drie T-stukken, onder de
 * twee flenzen en het lijf.
 *
 * Het blad toetst de staalkant en het beton onder de plaat. De verankering van de ankers
 * in het beton (uittrekken, betonkegel, splijten: EN 1992-4) is invoer: zonder die waarde
 * geeft het blad bij trek in de ankers geen eindoordeel.
 *
 * De vergelijking met gepubliceerde rekenvoorbeelden staat in docs/staalverbindingen.md,
 * de handberekeningen in scripts/check-staalverbindingen.mjs.
 *
 * Op papier beknopt: invoer in kolommen, per toets een regel en de samenvatting in één
 * tabel. Uitleg staat alleen op het scherm.
 */

export const kolomvoetplaat = `"Kolomvoetplaat — voetplaat met ankers volgens EN 1993-1-8

'<i>Voetplaat van een I- of H-kolom op beton, met een rij ankers aan weerszijden buiten de flenzen. Het moment werkt om de sterke as van de kolom. Het blad rekent met een drukpunt onder de drukflens en een trekpunt in de ankerrij, en toetst het beton onder de plaat, de voetplaat op buiging, de ankers op trek en de dwarskracht.</i><span class="alleen-scherm"></span>

@svg
<svg class="alleen-scherm" viewBox="0 -18 470 302" style="width:100%; max-width:560px; font-family:sans-serif; font-size:11px;">
  <rect x="10" y="150" width="250" height="84" style="fill:#e7e5e4; stroke:#a8a29e; stroke-width:0.6"/>
  <rect x="50" y="142" width="170" height="8" style="fill:#d6d3d1; stroke:#a8a29e; stroke-width:0.6"/>
  <rect x="50" y="130" width="170" height="12" style="fill:#5eaaa0; stroke:#2f7f73; stroke-width:0.6"/>
  <rect x="104" y="10" width="62" height="120" style="fill:#f1f5f9; stroke:#64748b; stroke-width:0.6"/>
  <rect x="95" y="10" width="9" height="120" style="fill:#94a3b8; stroke:#64748b; stroke-width:0.6"/>
  <rect x="166" y="10" width="9" height="120" style="fill:#94a3b8; stroke:#64748b; stroke-width:0.6"/>
  <path d="M68 120V214h10" style="stroke:#1e293b; stroke-width:2.6; fill:none"/>
  <path d="M62 126h12" style="stroke:#1e293b; stroke-width:5"/>
  <path d="M202 120V214h10" style="stroke:#1e293b; stroke-width:2.6; fill:none"/>
  <path d="M196 126h12" style="stroke:#1e293b; stroke-width:5"/>
  <path d="M135 -6V250" style="stroke:#94a3b8; stroke-width:0.7; stroke-dasharray:6 3 1 3"/>
  <path d="M95 0H175M95 -3v6M175 -3v6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="h_c" x="135" y="-4" text-anchor="middle" style="fill:#b45309">h<tspan dy="3" font-size="8">c</tspan></text>
  <path d="M50 246H68M50 243v6M68 243v6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="e_x" x="59" y="258" text-anchor="middle" style="fill:#b45309">e<tspan dy="3" font-size="8">x</tspan></text>
  <path d="M68 246H135M68 243v6M135 243v6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text x="101.5" y="258" text-anchor="middle" style="fill:#b45309">z<tspan dy="3" font-size="8">T</tspan></text>
  <path d="M135 246H170.5M135 243v6M170.5 243v6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text x="152.75" y="258" text-anchor="middle" style="fill:#b45309">z<tspan dy="3" font-size="8">C</tspan></text>
  <path d="M50 264H220M50 261v6M220 261v6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="l_p" x="135" y="276" text-anchor="middle" style="fill:#b45309">l<tspan dy="3" font-size="8">p</tspan></text>
  <path d="M232 130V142M229 130h6M229 142h6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="t_p" x="236" y="140" style="fill:#b45309">t<tspan dy="3" font-size="8">p</tspan></text>
  <path d="M135 22v24m-4-7 4 7 4-7" style="stroke:#0f766e; stroke-width:2; fill:none"/>
  <text data-invoer="N_Ed" x="142" y="38" style="fill:#0f766e">N<tspan dy="3" font-size="8">Ed</tspan></text>
  <path d="M121 62a22 22 0 1 1 0 40" style="stroke:#0f766e; stroke-width:2; fill:none"/>
  <path d="M115 57l7 5-7 6" style="stroke:#0f766e; stroke-width:2; fill:none"/>
  <text data-invoer="M_Ed" x="124" y="86" style="fill:#0f766e">M<tspan dy="3" font-size="8">Ed</tspan></text>
  <path d="M112 116h26m-7-4 7 4-7 4" style="stroke:#0f766e; stroke-width:2; fill:none"/>
  <text data-invoer="V_Ed" x="142" y="120" style="fill:#0f766e">V<tspan dy="3" font-size="8">Ed</tspan></text>
  <rect x="320" y="40" width="140" height="140" style="fill:#d5ece8; stroke:#5eaaa0"/>
  <rect x="355" y="75" width="7" height="70" style="fill:#94a3b8; stroke:#64748b; stroke-width:0.6"/>
  <rect x="418" y="75" width="7" height="70" style="fill:#94a3b8; stroke:#64748b; stroke-width:0.6"/>
  <rect x="362" y="107" width="56" height="6" style="fill:#94a3b8; stroke:#64748b; stroke-width:0.6"/>
  <polygon points="341,65 338,70.2 332,70.2 329,65 332,59.8 338,59.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="335" cy="65" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="341,155 338,160.2 332,160.2 329,155 332,149.8 338,149.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="335" cy="155" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="451,65 448,70.2 442,70.2 439,65 442,59.8 448,59.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="445" cy="65" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="451,155 448,160.2 442,160.2 439,155 442,149.8 448,149.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="445" cy="155" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <path d="M320 30H335M320 27v6M335 27v6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="e_x" x="327.5" y="26" text-anchor="middle" style="fill:#b45309">e<tspan dy="3" font-size="8">x</tspan></text>
  <path d="M320 196H460M320 193v6M460 193v6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="l_p" x="390" y="208" text-anchor="middle" style="fill:#b45309">l<tspan dy="3" font-size="8">p</tspan></text>
  <path d="M310 40V65M307 40h6M307 65h6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text x="306" y="56.5" text-anchor="end" style="fill:#b45309">e<tspan dy="3" font-size="8">a</tspan></text>
  <path d="M310 65V155M307 65h6M307 155h6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="w_a" x="306" y="114" text-anchor="end" style="fill:#b45309">w<tspan dy="3" font-size="8">a</tspan></text>
  <path d="M282 40V180M279 40h6M279 180h6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="b_p" x="278" y="114" text-anchor="end" style="fill:#b45309">b<tspan dy="3" font-size="8">p</tspan></text>
  <path d="M355 62H425M355 59v6M425 59v6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="h_c" x="390" y="58" text-anchor="middle" style="fill:#b45309">h<tspan dy="3" font-size="8">c</tspan></text>
  <path d="M432 75V145M429 75h6M429 145h6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="b_c" x="436" y="114" style="fill:#b45309">b<tspan dy="3" font-size="8">c</tspan></text>
</svg>
@end
#hide
kleur(u) = if(u > 1; "#b91c1c"; if(u > 0.9; "#b45309"; "#047857"))
oordeel(u) = if(u ≤ 1; "voldoet"; "voldoet niet")
'Naar boven afgerond: 1,004 staat er als 1,01 en nooit als 1,00.
ru(u) = ceil(u*100)/100
#show

# 1. Invoer

'<h6>Kolom</h6>
h_c = ?{200}*(mm)', hoogte<span class="kolom-2"></span>'
b_c = ?{200}*(mm)', flensbreedte<span class="kolom-2"></span>'
t_wc = ?{9}*(mm)', lijfdikte<span class="kolom-2"></span>'
t_fc = ?{15}*(mm)', flensdikte<span class="kolom-2"></span>'
@select staal_c "Staalsoort van de kolom"
  S235 = 235
  S275 = 275
  S355 = 355
  S460 = 460
@end

'<h6>Voetplaat</h6>
l_p = ?{420}*(mm)', lengte<span class="alleen-scherm">, in de richting van de kolomhoogte</span><span class="kolom-4"></span>'
b_p = ?{420}*(mm)', breedte<span class="kolom-4"></span>'
t_p = ?{30}*(mm)', dikte<span class="kolom-4"></span>'
a_f = ?{6}*(mm)', las flens<span class="alleen-scherm">, keeldoorsnede</span><span class="kolom-4"></span>'
@select staal_p "Staalsoort van de voetplaat"
  S235 = 235
  S275 = 275
  S355 = 355
  S460 = 460
  Andere, eigen waarde = 0
@end
#if staal_p ≡ 0
    f_yp = ?{255}*(N/mm^2)', vloeigrens van de voetplaat<span class="kolom-2"></span>'
#else
    #hide
    f_yp = staal_p*(1 N/mm^2)
    #show
#end if

'<h6>Beton en mortel</h6>
f_ck = ?{25}*(N/mm^2)', cilinderdruksterkte<span class="alleen-scherm">; C25/30 is 25</span><span class="kolom-2"></span>'
t_g = ?{30}*(mm)', dikte mortellaag<span class="kolom-2"></span>'
@select conc "Concentratiefactor"
  Uit de maten van de fundering = 1
  Eigen waarde = 2
@end
#if conc ≡ 1
    l_f = ?{1600}*(mm)', lengte fundering<span class="kolom-3"></span>'
    b_f = ?{1600}*(mm)', breedte fundering<span class="kolom-3"></span>'
    d_f = ?{1000}*(mm)', hoogte fundering<span class="kolom-3"></span>'
    #hide
    k_j0 = 1
    #show
#else
    k_j0 = ?{1.5}', concentratiefactor k<sub>j</sub><span class="alleen-scherm">, tussen 1 en 3</span><span class="kolom-3"></span>'
    #hide
    l_f = l_p
    b_f = b_p
    d_f = 0 mm
    #show
#end if
'<i>De voetplaat staat midden op de fundering. β<sub>j</sub> = 2/3 geldt voor een mortel met ten minste 0,2 maal de sterkte van het beton en een laag van hoogstens 0,2 maal de kleinste plaatmaat (6.2.5(7)).</i><span class="alleen-scherm"></span>

'<h6>Ankers</h6>
@select anker "Anker"
  M24 = 24
  M16 = 16
  M20 = 20
  M22 = 22
  M27 = 27
  M30 = 30
  M36 = 36
@end
@select klasse "Sterkteklasse"
  8.8 = 88
  4.6 = 46
  5.6 = 56
  10.9 = 109
  Andere, eigen waarden = 0
@end
#if klasse ≡ 0
    f_ub = ?{470}*(N/mm^2)', treksterkte van het anker<span class="kolom-2"></span>'
    f_yb = ?{355}*(N/mm^2)', vloeigrens van het anker<span class="kolom-2"></span>'
#else
    #hide
    f_ub = floor(klasse/10)*100*(1 N/mm^2)
    f_yb = f_ub*(klasse - 10*floor(klasse/10))/10
    #show
#end if
@select draad "Draad van het anker"
  Gerold = 1
  Gesneden = 2
@end
n_a = ?{2}', ankers per rij<span class="alleen-scherm">, aan elke zijde van de kolom</span><span class="kolom-2"></span>'
e_x = ?{50}*(mm)', anker tot plaatrand<span class="alleen-scherm">, in de lengterichting</span><span class="kolom-2"></span>'
w_a = ?{240}*(mm)', h.o.h. buitenste ankers<span class="alleen-scherm"> in een rij</span><span class="kolom-2"></span>'
t_r = ?{5}*(mm)', dikte ring<span class="alleen-scherm"> of volgplaat onder de moer</span><span class="kolom-2"></span>'
N_Rd,a = ?{0}*(kN)', verankering in het beton, per anker<span class="alleen-scherm">: de rekenwaarde volgens EN 1992-4 (uittrekken, betonkegel, splijten); 0 = niet aangetoond</span>'

'<h6>Belasting, UGT</h6>
N_Ed = ?{500}*(kN)', normaalkracht<span class="alleen-scherm">, druk positief en trek negatief</span><span class="kolom-3"></span>'
M_Ed = ?{80}*(kN*m)', moment<span class="alleen-scherm"> om de sterke as</span><span class="kolom-3"></span>'
V_Ed = ?{50}*(kN)', dwarskracht<span class="kolom-3"></span>'
@select schuif "Dwarskracht opgenomen door"
  Wrijving en ankers = 1
  Alleen wrijving = 2
@end

#hide
d_a = anker*(1 mm)
z_T = l_p/2 - e_x
e_a = (b_p - w_a)/2
m_x = z_T - h_c/2 - 0.8*a_f*sqrt(2)
ok_kolom = bool(h_c > 0 mm)*bool(b_c > 0 mm)*bool(t_wc > 0 mm)*bool(t_fc > 0 mm)*bool(h_c > 2*t_fc)*bool(b_c > t_wc)
ok_plaat = bool(t_p > 0 mm)*bool(l_p ≥ h_c)*bool(b_p ≥ b_c)*bool(f_yp > 0 N/mm^2)*bool(a_f ≥ 0 mm)
ok_beton = bool(f_ck > 0 N/mm^2)*bool(t_g ≥ 0 mm)*if(conc ≡ 1; bool(l_f ≥ l_p)*bool(b_f ≥ b_p)*bool(d_f > 0 mm); bool(k_j0 ≥ 1)*bool(k_j0 ≤ 3))
ok_anker = bool(n_a ≥ 2)*bool(n_a ≡ round(n_a))*bool(e_x > d_a/2)*bool(w_a > 0 mm)*bool(e_a > d_a/2)*bool(m_x > 0 mm)*bool(t_r ≥ 0 mm)*bool(N_Rd,a ≥ 0 kN)*bool(f_ub > 0 N/mm^2)*bool(f_yb > 0 N/mm^2)*bool(f_yb ≤ f_ub)
ok_last = bool(V_Ed ≥ 0 kN)*(1 - bool(N_Ed ≡ 0 kN)*bool(M_Ed ≡ 0 kN*m)*bool(V_Ed ≡ 0 kN))
ok_mortel = bool(t_g ≤ 0.2*min(l_p; b_p))
invoer_ok = ok_kolom*ok_plaat*ok_beton*ok_anker*ok_last*ok_mortel
#show

#if invoer_ok ≡ 1
    #hide
    g_l = if(conc ≡ 1; min(l_f; l_p + 300 mm); l_p + 300 mm)
    g_b = if(conc ≡ 1; min(b_f; b_p + 300 mm); b_p + 300 mm)
    g_d = if(conc ≡ 1; min(d_f; 200 mm); 200 mm)
    g_H = h_c + 200 mm
    #pre
    @3d
    eenheid mm
    camera iso
    hoogte 300
    raster uit
    assen uit
    // beton, mortel en voetplaat; z = 0 is de onderkant van de voetplaat
    doos {{-g_l/2}} {{-g_b/2}} {{-t_g - g_d}} {{g_l}} {{g_b}} {{g_d}} beton
    #if t_g > 0 mm
    doos {{-l_p/2}} {{-b_p/2}} {{-t_g}} {{l_p}} {{b_p}} {{t_g}} #a8a29e
    #end if
    doos {{-l_p/2}} {{-b_p/2}} 0 {{l_p}} {{b_p}} {{t_p}} #5eaaa0
    // de kolom: de flenzen haaks op x, het moment werkt in het vlak x-z
    doos {{-h_c/2}} {{-b_c/2}} {{t_p}} {{t_fc}} {{b_c}} {{g_H}} staal
    doos {{h_c/2 - t_fc}} {{-b_c/2}} {{t_p}} {{t_fc}} {{b_c}} {{g_H}} staal
    doos {{-h_c/2 + t_fc}} {{-t_wc/2}} {{t_p}} {{h_c - 2*t_fc}} {{t_wc}} {{g_H}} staal
    #for i = 0 : 1
    #if a_f > 0 mm
    buis {{(2*i - 1)*h_c/2}} {{-b_c/2}} {{t_p}} {{(2*i - 1)*h_c/2}} {{b_c/2}} {{t_p}} {{2.83*a_f}} #0f766e
    #end if
    #for k = 1 : n_a
    #if t_r > 0 mm
    buis {{(2*i - 1)*z_T}} {{-w_a/2 + (k - 1)*w_a/(n_a - 1)}} {{t_p}} {{(2*i - 1)*z_T}} {{-w_a/2 + (k - 1)*w_a/(n_a - 1)}} {{t_p + t_r}} {{2.2*d_a}} grijs
    #end if
    buis {{(2*i - 1)*z_T}} {{-w_a/2 + (k - 1)*w_a/(n_a - 1)}} {{t_p + t_r}} {{(2*i - 1)*z_T}} {{-w_a/2 + (k - 1)*w_a/(n_a - 1)}} {{t_p + t_r + 0.8*d_a}} {{1.7*d_a}} #334155
    buis {{(2*i - 1)*z_T}} {{-w_a/2 + (k - 1)*w_a/(n_a - 1)}} {{t_p + t_r + 0.8*d_a}} {{(2*i - 1)*z_T}} {{-w_a/2 + (k - 1)*w_a/(n_a - 1)}} {{t_p + t_r + 1.4*d_a}} {{d_a}} #334155
    #loop
    #loop
    @end
    '<i>De kolomvoet in 3D met de ingevoerde maten. Het beton is rond de voetplaat afgebroken getekend. Draai het beeld met de muis.</i>
    #show
    #hide
    γ_M0 = 1.0
    γ_M2 = 1.25
    γ_C = 1.5
    α_cc = 1.0
    //@nb γ_M0 6.1(1)
    //@nb γ_M2 2.2(2)
    //@nb γ_C EN 1992-1-1, 2.4.2.4
    //@nb α_cc EN 1992-1-1, 3.1.6(1)
    f_yc = staal_c*(1 N/mm^2)
    'Ankertabel: d | A_s (mm²), spanningsdoorsnede.
    ankertabel = [16; 20; 22; 24; 27; 30; 36 | 157; 245; 303; 353; 459; 561; 817]
    A_s = hlookup(ankertabel; anker; 1; 2)*(1 mm^2)
    'Gemiddelde van de sleutelwijdte en de maat over de hoeken van de moer: d | d_m (mm).
    moermaat = [16; 20; 22; 24; 27; 30; 36 | 25.9; 32.3; 34.5; 38.8; 44.2; 49.6; 59.3]
    d_m = hlookup(moermaat; anker; 1; 2)*(1 mm)
    'Treksterkte van de voetplaat: tabel 3.1 van EN 1993-1-1; bij een eigen vloeigrens die vloeigrens, aan de veilige kant.
    staaltabel = [235; 275; 355; 460 | 360; 430; 490; 540]
    f_up = if(staal_p ≡ 0; f_yp; hlookup(staaltabel; max(staal_p; 235); 1; 2)*(1 N/mm^2))
    β_j = 2/3
    #show

    # 2. Beton onder de voetplaat

    f_cd = α_cc*f_ck/γ_C', EN 1992-1-1, 3.1.6 (NB)'
    #if conc ≡ 1
        a_1 = min(l_f; 3*l_p; l_p + d_f)', fundering die meetelt, lengte<span class="alleen-scherm">: tot drie maal de plaatmaat en tot de plaatmaat plus de hoogte (EN 1992-1-1, 6.7)</span>'
        b_1 = min(b_f; 3*b_p; b_p + d_f)', fundering die meetelt, breedte'
        k_j = min(a_1/l_p; b_1/b_p)', concentratiefactor<span class="alleen-scherm">: √(A<sub>c1</sub>/A<sub>c0</sub>) met A<sub>c1</sub> gelijkvormig aan de voetplaat, EN 1992-1-1 (6.63); de kleinste van de twee richtingen telt</span>'
    #else
        k_j = k_j0', concentratiefactor, invoer'
    #end if
    f_jd = β_j*k_j*f_cd', (6.6)<span class="alleen-scherm">, met β<sub>j</sub> = 2/3</span>'
    c_p = t_p*sqrt(f_yp/(3*f_jd*γ_M0))', uitkraging c, (6.5)'
    b_eff = t_fc + min(c_p; (l_p - h_c)/2) + min(c_p; (h_c - 2*t_fc)/2)', T-stuk onder een flens, breedte<span class="alleen-scherm">; de uitkraging stopt bij de plaatrand en halverwege het lijf</span>'
    l_eff = b_c + 2*min(c_p; (b_p - b_c)/2)', T-stuk onder een flens, lengte'
    F_C,pl = f_jd*b_eff*l_eff to kN', beton onder een flens, (6.4)'
    W_pl = b_c*t_fc*(h_c - t_fc) + t_wc*(h_c - 2*t_fc)^2/4 to cm^3', kolom, uit de maten zonder afrondingen'
    F_c,fc = W_pl*f_yc/(γ_M0*(h_c - t_fc)) to kN', kolomflens en lijf op druk, (6.21)<span class="alleen-scherm">: M<sub>c,Rd</sub>/(h − t<sub>f</sub>)</span>'
    F_C,Rd = min(F_C,pl; F_c,fc) to kN', drukpunt'
    #hide
    c_i = min(c_p; (h_c - 2*t_fc)/2)
    c_w = min(c_p; (b_p - t_wc)/2)
    A_w = max(h_c - 2*t_fc - 2*c_i; 0 mm)*(t_wc + 2*c_w)
    #show
    A_w', T-stuk onder het lijf<span class="alleen-scherm">: het deel tussen de T-stukken van de flenzen, met de uitkraging c aan weerszijden van het lijf</span><span class="kolom-2"></span>'
    N_j,Rd = f_jd*(2*b_eff*l_eff + A_w) to kN', alleen druk, 6.2.8.2(1)<span class="alleen-scherm">: drie T-stukken zonder overlap</span>'

    # 3. Ankerrij op trek

    m_x', anker tot de las<span class="kolom-2"></span>'
    e_a', anker tot de zijrand<span class="kolom-2"></span>'
    z_T', anker tot hart kolom<span class="kolom-2"></span>'
    A_s', spanningsdoorsnede anker<span class="kolom-2"></span>'
    l_cp = min(2*π*m_x; π*m_x + w_a; π*m_x + 2*e_a)', tabel 6.6, cirkelvormig<span class="alleen-scherm">; bij meer dan twee ankers de patronen van de twee buitenste, aan de veilige kant</span>'
    l_nc = min(4*m_x + 1.25*e_x; e_a + 2*m_x + 0.625*e_x; 0.5*b_p; 0.5*w_a + 2*m_x + 0.625*e_x)', tabel 6.6, overig'
    l_eff,1 = min(l_cp; l_nc)', kleinste patroon'
    M_pl,1 = 0.25*l_eff,1*t_p^2*f_yp/γ_M0 to kN*m', tabel 6.2'
    #if draad ≡ 2
        F_t,Rd = 0.85*0.9*f_ub*A_s/γ_M2 to kN', anker op trek, tabel 3.4<span class="alleen-scherm">; een gesneden draad telt voor 0,85 (3.6.1(3))</span>'
    #else
        F_t,Rd = 0.9*f_ub*A_s/γ_M2 to kN', anker op trek, tabel 3.4'
    #end if
    B_p,Rd = 0.6*π*d_m*t_p*f_up/γ_M2 to kN', doorponsen van de voetplaat onder de moer, tabel 3.4<span class="alleen-scherm">, met d<sub>m</sub> het gemiddelde van sleutelwijdte en hoekmaat van de moer</span>'
    #if N_Rd,a > 0 kN
        F_t,a = min(F_t,Rd; B_p,Rd; N_Rd,a) to kN', per anker, met de verankering in het beton'
    #else
        F_t,a = min(F_t,Rd; B_p,Rd) to kN', per anker'
    #end if
    L_b = 8*d_a + t_g + t_p + t_r + 0.4*d_a', rekbare lengte van het anker<span class="alleen-scherm">: 8d in het beton, mortel, plaat, ring en een halve moer</span>'
    L_bs = 8.8*m_x^3*A_s*(n_a/2)/(l_eff,1*t_p^3)', grens voor wrikkrachten, tabel 6.2'
    F_T,12 = 2*M_pl,1/m_x to kN', vorm 1-2: de plaat vloeit, zonder wrikkracht<span class="alleen-scherm">; voor de dikte van de voetplaat telt een wrikkracht niet mee (6.2.6.11(2))</span>'
    #if L_b ≤ L_bs
        n_pr = min(e_x; 1.25*m_x)', n, tabel 6.2<span class="kolom-2"></span>'
        M_pl,2 = 0.25*l_nc*t_p^2*f_yp/γ_M0 to kN*m', tabel 6.2'
        F_T,2 = (2*M_pl,2 + n_pr*n_a*F_t,a)/(m_x + n_pr) to kN', vorm 2: plaat en ankers, met wrikkracht op de ankers'
        F_T,3 = n_a*F_t,a to kN', vorm 3: de ankers'
        F_T,Rd = min(F_T,12; F_T,2; F_T,3) to kN', trekpunt<span class="alleen-scherm">: de plaat zonder, de ankers met wrikkracht</span>'
    #else
        F_T,3 = n_a*F_t,a to kN', vorm 3: de ankers'
        F_T,Rd = min(F_T,12; F_T,3) to kN', trekpunt<span class="alleen-scherm">, zonder wrikkrachten: het anker is langer dan de grens</span>'
    #end if

    # 4. Krachten en toetsing

    #hide
    'Evenwicht om het drukpunt en om het trekpunt; N druk positief.
    z_C = (h_c - t_fc)/2
    z_h = z_T + z_C
    T_ev = (abs(M_Ed) - N_Ed*z_C)/z_h
    C_ev = (abs(M_Ed) + N_Ed*z_T)/z_h
    geval = if(T_ev ≤ 0 kN; 1; if(C_ev ≤ 0 kN; 3; 2))
    #show
    z_C = (h_c - t_fc)/2', drukpunt tot hart kolom'
    z_h = z_T + z_C', hefboomsarm'
    #if geval ≡ 2
        F_T,Ed = (abs(M_Ed) - N_Ed*z_C)/z_h to kN', trek in de ankerrij'
        F_C,Ed = (abs(M_Ed) + N_Ed*z_T)/z_h to kN', druk onder de flens'
        M_j,Rd = min(F_T,Rd*z_h + N_Ed*z_C; F_C,Rd*z_h - N_Ed*z_T) to kN*m', momentweerstand bij deze N<sub>Ed</sub>, tabel 6.7'
        UC_T = F_T,Ed/F_T,Rd', voetplaat en ankers op trek'
        UC_C = F_C,Ed/F_C,Rd', drukpunt'
    #else if geval ≡ 1
        #hide
        F_T,Ed = 0 kN
        UC_T = 0
        #show
        #if abs(M_Ed) > 0 kN*m
            F_C,Ed = N_Ed/2 + abs(M_Ed)/(2*z_C) to kN', druk onder de zwaarste flens<span class="alleen-scherm">; beide flenzen staan op druk</span>'
            UC_C = F_C,Ed/F_C,Rd', drukpunt'
        #else
            UC_C = N_Ed/N_j,Rd', alleen druk, 6.2.8.2'
        #end if
    #else
        #hide
        UC_C = 0
        #show
        F_T,Ed = -N_Ed/2 + abs(M_Ed)/(2*z_T) to kN', trek in de zwaarste ankerrij<span class="alleen-scherm">; beide rijen staan op trek</span>'
        UC_T = F_T,Ed/F_T,Rd', voetplaat en ankers op trek'
    #end if

    # 5. Dwarskracht

    F_f,Rd = 0.2*max(N_Ed; 0 kN) to kN', wrijving, (6.1)<span class="alleen-scherm">, met C<sub>f,d</sub> = 0,20 voor zand-cementmortel</span>'
    #if schuif ≡ 1
        α_bc = min(0.44 - 0.0003*f_yb/(1 N/mm^2); 0.5)', (6.2)<span class="alleen-scherm">; dat is steeds minder dan α<sub>v</sub> uit tabel 3.4</span>'
        F_vb,Rd = α_bc*f_ub*A_s/γ_M2 to kN', anker op afschuiving, (6.2)'
        F_v,Rd = F_f,Rd + 2*n_a*F_vb,Rd to kN', (6.3)'
    #else
        #hide
        F_vb,Rd = 0 kN
        #show
        F_v,Rd = F_f,Rd to kN', alleen wrijving'
    #end if
    #if V_Ed > 0 kN
        UC_V = V_Ed/F_v,Rd', dwarskracht'
    #else
        #hide
        UC_V = 0
        #show
    #end if
    #hide
    'Een anker op trek en afschuiving: tabel 3.4, met de dwarskracht die de wrijving niet opneemt.
    trek = bool(F_T,Ed > 0 kN)
    V_rest = if(schuif ≡ 1; max(V_Ed - F_f,Rd; 0 kN)/(2*n_a); 0 kN)
    samen = trek*bool(V_rest > 0 kN)
    #show
    #if samen ≡ 1
        V_a = max(V_Ed - F_f,Rd; 0 kN)/(2*n_a) to kN', dwarskracht per anker, na de wrijving'
        UC_VT = V_a/F_vb,Rd + F_T,Ed/n_a/(1.4*F_t,a)', anker op trek en afschuiving, tabel 3.4'
    #else
        #hide
        UC_VT = 0
        #show
    #end if
    #hide
    UC_hoogst = max(UC_C; UC_T; UC_V; UC_VT)
    #show

    # 6. Samenvatting

    '<table style="width:100%; border-collapse:collapse; font-size:0.9em; line-height:1.15;">
    '<tr style="border-bottom:2px solid #374151;"><th style="text-align:left; padding:2px 8px;">Toets</th><th style="text-align:left; padding:2px 8px;">Artikel</th><th style="text-align:right; padding:2px 8px;">UC</th><th style="text-align:left; padding:2px 8px;">Uitkomst</th></tr>
    #if UC_C > 0
        '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Beton onder de voetplaat en kolomflens op druk</td><td style="padding:1px 8px;">6.2.5, 6.2.6.7, 6.2.8</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_C)'">'ru(UC_C)'</td><td style="padding:1px 8px; color:'kleur(UC_C)'">'oordeel(UC_C)'</td></tr>
    #else
        '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Beton onder de voetplaat en kolomflens op druk</td><td style="padding:1px 8px;">6.2.5, 6.2.6.7, 6.2.8</td><td style="padding:1px 8px; text-align:right;">—</td><td style="padding:1px 8px; color:#64748b;">niet van toepassing<span class="alleen-scherm">, geen druk onder de plaat</span></td></tr>
    #end if
    #if trek ≡ 1
        '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Voetplaat op buiging en ankers op trek</td><td style="padding:1px 8px;">6.2.6.11, tabel 6.2</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_T)'">'ru(UC_T)'</td><td style="padding:1px 8px; color:'kleur(UC_T)'">'oordeel(UC_T)'</td></tr>
        #if N_Rd,a > 0 kN
            '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Verankering in het beton</td><td style="padding:1px 8px;">EN 1992-4</td><td style="padding:1px 8px; text-align:right;">—</td><td style="padding:1px 8px; color:#64748b;">invoer<span class="alleen-scherm">, in de ankerweerstand verwerkt</span></td></tr>
        #else
            '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Verankering in het beton</td><td style="padding:1px 8px;">EN 1992-4</td><td style="padding:1px 8px; text-align:right;">—</td><td style="padding:1px 8px; color:#b45309; font-weight:700;">niet getoetst</td></tr>
        #end if
    #else
        '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Voetplaat op buiging en ankers op trek</td><td style="padding:1px 8px;">6.2.6.11, tabel 6.2</td><td style="padding:1px 8px; text-align:right;">—</td><td style="padding:1px 8px; color:#64748b;">niet van toepassing<span class="alleen-scherm">, geen trek in de ankers</span></td></tr>
    #end if
    #if V_Ed > 0 kN
        '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Dwarskracht</td><td style="padding:1px 8px;">6.2.2</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_V)'">'ru(UC_V)'</td><td style="padding:1px 8px; color:'kleur(UC_V)'">'oordeel(UC_V)'</td></tr>
    #else
        '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Dwarskracht</td><td style="padding:1px 8px;">6.2.2</td><td style="padding:1px 8px; text-align:right;">—</td><td style="padding:1px 8px; color:#64748b;">niet van toepassing<span class="alleen-scherm">, geen dwarskracht</span></td></tr>
    #end if
    #if UC_VT > 0
        '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Anker op trek en afschuiving</td><td style="padding:1px 8px;">tabel 3.4</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_VT)'">'ru(UC_VT)'</td><td style="padding:1px 8px; color:'kleur(UC_VT)'">'oordeel(UC_VT)'</td></tr>
    #end if
    '</table>

    #hide
    eind_ok = bool(UC_hoogst ≤ 1)*(1 - trek*bool(N_Rd,a ≤ 0 kN))
    #show
    #if UC_hoogst > 1
        UC_max = ru(UC_hoogst)'<span class="alleen-scherm"></span>'
        UC_max'<span class="alleen-afdruk"></span>'
        '<span class="alleen-scherm"><b>Maatgevende UC = 'UC_max'</b></span><span class="oordeel" style="color: red"> > 1.0 → <b>Voetplaat voldoet niet</b></span>
    #else if eind_ok ≡ 1
        UC_max = ru(UC_hoogst)'<span class="alleen-scherm"></span>'
        UC_max'<span class="alleen-afdruk"></span>'
        '<span class="alleen-scherm"><b>Maatgevende UC = 'UC_max'</b></span><span class="oordeel" style="color: green"> ≤ 1.0 → <b>Voetplaat voldoet</b></span>
    #else
        '<span class="oordeel" style="color:#b45309"><b>Eindoordeel: niet getoetst</b></span>. De hoogste UC van de overige toetsen is 'ru(UC_hoogst)'.
        'De ankers staan op trek en de verankering in het beton is niet ingevoerd.
    #end if
    'Buiten dit blad: de verankering van de ankers in het beton (EN 1992-4), de lassen tussen kolom en voetplaat, ankers tussen de flenzen, een moment om de zwakke as, een dwarskrachtnok, de stijfheid van de kolomvoet, de fundering zelf, vermoeiing en brand.
#else
    # 2. Invoercontrole
    #if ok_kolom ≡ 0
        '<span style="color:#b91c1c">Ongeldig: de maten van de kolom moeten groter zijn dan 0 en samen een I-profiel vormen.</span>
    #end if
    #if ok_plaat ≡ 0
        '<span style="color:#b91c1c">Ongeldig: de voetplaat moet een dikte en een vloeigrens hebben en ten minste zo groot zijn als de kolom.</span>
    #end if
    #if ok_beton ≡ 0
        '<span style="color:#b91c1c">Ongeldig: de betonsterkte moet groter zijn dan 0, de fundering ten minste zo groot als de voetplaat, en een eigen concentratiefactor tussen 1 en 3.</span>
    #end if
    #if ok_anker ≡ 0
        '<span style="color:#b91c1c">Ongeldig: ten minste twee ankers per rij, binnen de voetplaat en buiten de flens van de kolom, met een treksterkte die niet kleiner is dan de vloeigrens.</span>
    #end if
    #if ok_last ≡ 0
        '<span style="color:#b91c1c">Ongeldig: er moet een belasting zijn, en de dwarskracht mag niet negatief zijn.</span>
    #end if
    #if ok_mortel ≡ 0
        '<span style="color:#b91c1c">Ongeldig: de mortellaag is dikker dan 0,2 maal de kleinste plaatmaat; β<sub>j</sub> = 2/3 geldt dan niet (6.2.5(7)).</span>
    #end if
    '<span class="oordeel" style="color:#b91c1c"><b>Eindoordeel: ongeldige invoer, niet getoetst</b></span>
#end if
`;
