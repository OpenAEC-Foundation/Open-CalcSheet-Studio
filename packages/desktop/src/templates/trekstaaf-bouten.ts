/**
 * Geboute trekverbinding — een trekstaaf (strip of hoekstaal) met bouten aan een
 * schetsplaat, volgens NEN-EN 1993-1-8 (3.5 t/m 3.10) en NEN-EN 1993-1-1 (6.2.3) met de
 * Nederlandse nationale bijlage. Bouten op afschuiving en stuik (categorie A).
 *
 * De boutgroep volgt 3.7: is de afschuifweerstand van elke bout ten minste zijn
 * stuikweerstand, dan telt de som van de stuikweerstanden; anders het aantal bouten maal
 * de kleinste weerstand. De eindbout van de staaf is in de schetsplaat een binnenbout en
 * omgekeerd; per bout telt de kleinste van de twee delen.
 *
 * De vergelijking met gepubliceerde rekenvoorbeelden staat in docs/staalverbindingen.md,
 * de handberekeningen in scripts/check-staalverbindingen.mjs.
 *
 * Op papier beknopt: invoer in kolommen, per toets een regel en de samenvatting in één
 * tabel. Uitleg staat alleen op het scherm.
 */

export const trekstaafBouten = `"Geboute trekverbinding — trekstaaf aan schetsplaat volgens EN 1993-1-8

'<i>Een trekstaaf met bouten aan een schetsplaat: een strip, of een hoekstaal dat met één been is aangesloten. De bouten dragen op afschuiving en stuik. Het blad toetst de boutgroep, de bruto en netto doorsnede van de staaf en de blokafscheuring in staaf en schetsplaat.</i><span class="alleen-scherm"></span>

@svg
<svg class="alleen-scherm" viewBox="0 0 470 190" style="width:100%; max-width:560px; font-family:sans-serif; font-size:11px;">
  <rect x="10" y="22" width="210" height="150" style="fill:#e2e8f0; stroke:#64748b; stroke-width:0.6"/>
  <rect x="110" y="57" width="300" height="80" style="fill:#cbd5e1; stroke:#94a3b8"/>
  <polygon points="136,77 133,82.2 127,82.2 124,77 127,71.8 133,71.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="130" cy="77" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="136,117 133,122.2 127,122.2 124,117 127,111.8 133,111.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="130" cy="117" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="171,77 168,82.2 162,82.2 159,77 162,71.8 168,71.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="165" cy="77" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="171,117 168,122.2 162,122.2 159,117 162,111.8 168,111.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="165" cy="117" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="206,77 203,82.2 197,82.2 194,77 197,71.8 203,71.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="200" cy="77" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <polygon points="206,117 203,122.2 197,122.2 194,117 197,111.8 203,111.8" style="fill:#475569; stroke:#1e293b; stroke-width:0.8"/><circle cx="200" cy="117" r="2.6" style="fill:#cbd5e1; stroke:#1e293b; stroke-width:0.6"/>
  <path d="M110 46H130M110 43v6M130 43v6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="e_1" x="120" y="42" text-anchor="middle" style="fill:#b45309">e<tspan dy="3" font-size="8">1</tspan></text>
  <path d="M130 46H165M130 43v6M165 43v6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="p_1" x="147.5" y="42" text-anchor="middle" style="fill:#b45309">p<tspan dy="3" font-size="8">1</tspan></text>
  <path d="M200 156H220M200 153v6M220 153v6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="e_1s" x="210" y="168" text-anchor="middle" style="fill:#b45309">e<tspan dy="3" font-size="8">1s</tspan></text>
  <path d="M250 57V77M247 57h6M247 77h6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="e_2" x="254" y="71" style="fill:#b45309">e<tspan dy="3" font-size="8">2</tspan></text>
  <path d="M250 77V117M247 77h6M247 117h6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="p_2" x="254" y="101" style="fill:#b45309">p<tspan dy="3" font-size="8">2</tspan></text>
  <path d="M300 57V137M297 57h6M297 137h6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="b_st" x="304" y="101" style="fill:#b45309">b<tspan dy="3" font-size="8">st</tspan></text>
  <path d="M372 97h46m-8-5 8 5-8 5" style="stroke:#0f766e; stroke-width:2; fill:none"/>
  <text data-invoer="N_Ed" x="424" y="101" style="fill:#0f766e">N<tspan dy="3" font-size="8">Ed</tspan></text>
</svg>
@end
#hide
kleur(u) = if(u > 1; "#b91c1c"; if(u > 0.9; "#b45309"; "#047857"))
oordeel(u) = if(u ≤ 1; "voldoet"; "voldoet niet")
'Naar boven afgerond: 1,004 staat er als 1,01 en nooit als 1,00.
ru(u) = ceil(u*100)/100
#show

# 1. Invoer

'<h6>Trekstaaf en schetsplaat</h6>
@select staaf "Trekstaaf"
  Strip of plaat = 1
  Hoekstaal, met één been aangesloten = 2
@end
@select n_st "Aantal staven"
  Eén staaf, enkelsnedig = 1
  Twee gelijke staven aan weerszijden van de schetsplaat, dubbelsnedig = 2
@end
#if staaf ≡ 1
    b_st = ?{160}*(mm)', breedte strip<span class="kolom-3"></span>'
    t_st = ?{10}*(mm)', dikte strip<span class="kolom-3"></span>'
    #hide
    A_st = b_st*t_st
    been = 1
    b_k = 0 mm
    #show
#else
    A_st = ?{1510}*(mm^2)', doorsnede van één hoekstaal<span class="kolom-2"></span>'
    t_st = ?{10}*(mm)', dikte van het aangesloten been<span class="kolom-2"></span>'
    e_2 = ?{35}*(mm)', boutlijn tot de vrije rand van het been<span class="kolom-2"></span>'
    @select been "Aangesloten been"
      Gelijkbenig hoekstaal, of het lange been = 1
      Het korte been van een ongelijkbenig hoekstaal = 2
    @end
    #if been ≡ 2
        b_k = ?{80}*(mm)', breedte van het korte been<span class="kolom-2"></span>'
    #else
        #hide
        b_k = 0 mm
        #show
    #end if
#end if
t_s = ?{12}*(mm)', dikte schetsplaat<span class="kolom-3"></span>'
@select staalsoort "Staalsoort van staaf en schetsplaat"
  S235 = 235
  S275 = 275
  S355 = 355
  S460 = 460
  Andere, eigen waarden = 0
@end
#if staalsoort ≡ 0
    f_y = ?{355}*(N/mm^2)', vloeigrens<span class="kolom-2"></span>'
    f_u = ?{490}*(N/mm^2)', treksterkte<span class="kolom-2"></span>'
#else
    #hide
    'Tabel 3.1 van EN 1993-1-1 (t ≤ 40 mm): staalsoort | f_u.
    staaltabel = [235; 275; 355; 460 | 360; 430; 490; 540]
    f_y = staalsoort*(1 N/mm^2)
    f_u = hlookup(staaltabel; staalsoort; 1; 2)*(1 N/mm^2)
    #show
#end if

'<h6>Bouten</h6>
@select bout "Bout"
  M20 = 20
  M12 = 12
  M16 = 16
  M22 = 22
  M24 = 24
  M27 = 27
  M30 = 30
  M36 = 36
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
n_1 = ?{3}', bouten per lijn<span class="alleen-scherm">, achter elkaar in de krachtrichting</span><span class="kolom-3"></span>'
#if staaf ≡ 1
    n_2 = ?{2}', boutlijnen<span class="alleen-scherm">, naast elkaar</span><span class="kolom-3"></span>'
    p_2 = ?{80}*(mm)', h.o.h. lijnen<span class="alleen-scherm">; telt alleen bij meer dan één lijn</span><span class="kolom-3"></span>'
    #hide
    e_2 = (b_st - (n_2 - 1)*p_2)/2
    #show
#else
    #hide
    n_2 = 1
    p_2 = 0 mm
    #show
#end if
p_1 = ?{70}*(mm)', h.o.h. bouten<span class="alleen-scherm">, in de krachtrichting</span><span class="kolom-3"></span>'
e_1 = ?{40}*(mm)', eindafstand staaf<span class="kolom-3"></span>'
e_1s = ?{40}*(mm)', eindafstand schetsplaat<span class="kolom-3"></span>'

'<h6>Belasting</h6>
N_Ed = ?{250}*(kN)', trekkracht in de verbinding, UGT<span class="alleen-scherm">; bij twee staven de som</span><span class="kolom-2"></span>'

#hide
d_b = bout*(1 mm)
ok_maten = bool(t_st > 0 mm)*bool(t_s > 0 mm)*bool(A_st > n_2*d_0*t_st)*bool(f_y > 0 N/mm^2)*bool(f_u ≥ f_y)
'Het korte been: breder dan de randafstand van de boutlijn, en er blijft een netto doorsnede over.
ok_been = if(been ≡ 2; bool(b_k > e_2)*bool(2*b_k - t_st > d_0); 1)
'Normale gaten: 1 mm speling bij M12, 2 mm tot en met M24, 3 mm daarboven.
ok_gat = bool(d_0 - d_b ≤ if(bout ≥ 27; 3 mm; if(bout ≥ 16; 2 mm; 1 mm)))
ok_bout = bool(d_0 > d_b)*bool(n_1 ≥ 1)*bool(n_1 ≡ round(n_1))*bool(n_2 ≥ 1)*bool(n_2 ≡ round(n_2))*bool(p_1 > d_0)*bool(e_1 > d_0/2)*bool(e_1s > d_0/2)*bool(e_2 > d_0/2)*(1 - bool(n_2 > 1)*bool(p_2 ≤ d_0))
ok_last = bool(N_Ed > 0 kN)
invoer_ok = ok_maten*ok_been*ok_bout*ok_gat*ok_last
#show

#if invoer_ok ≡ 1
    #hide
    #if staaf ≡ 1
        g_b = b_st
        g_u = 0 mm
    #else
        g_s = A_st/(1 mm^2)/(t_st/(1 mm)) + t_st/(1 mm)
        g_b = if(been ≡ 2; b_k; g_s/2*(1 mm))
        g_u = if(been ≡ 2; g_s*(1 mm) - b_k; g_b)
    #end if
    g_x = e_1 + (n_1 - 1)*p_1 + e_1s
    g_L = g_x + g_b + 120 mm
    g_n = if(n_st ≡ 2; t_s/2 + t_st; t_s/2)
    #pre
    @3d
    eenheid mm
    camera iso
    hoogte 300
    raster uit
    assen uit
    // de schetsplaat in het vlak x-z, de kracht langs x; z = 0 is de bovenste boutlijn
    doos {{-80 mm}} {{-t_s/2}} {{e_2 - g_b - 60 mm}} {{g_x + 80 mm}} {{t_s}} {{g_b + 120 mm}} #5eaaa0
    // de staaf aan de voorkant, bij een hoekstaal met het uitstekende been onderaan
    doos 0 {{-t_s/2}} {{e_2 - g_b}} {{g_L}} {{-t_st}} {{g_b}} staal
    #if staaf ≡ 2
    doos 0 {{-t_s/2}} {{e_2 - g_b}} {{g_L}} {{-g_u}} {{t_st}} staal
    #end if
    #if n_st ≡ 2
    doos 0 {{t_s/2}} {{e_2 - g_b}} {{g_L}} {{t_st}} {{g_b}} staal
    #if staaf ≡ 2
    doos 0 {{t_s/2}} {{e_2 - g_b}} {{g_L}} {{g_u}} {{t_st}} staal
    #end if
    #end if
    #for i = 1 : n_1
    #for j = 1 : n_2
    buis {{e_1 + (i - 1)*p_1}} {{-t_s/2 - t_st - 0.65*d_b}} {{-(j - 1)*p_2}} {{e_1 + (i - 1)*p_1}} {{-t_s/2 - t_st}} {{-(j - 1)*p_2}} {{1.7*d_b}} #334155
    buis {{e_1 + (i - 1)*p_1}} {{g_n}} {{-(j - 1)*p_2}} {{e_1 + (i - 1)*p_1}} {{g_n + 0.8*d_b}} {{-(j - 1)*p_2}} {{1.7*d_b}} #334155
    #loop
    #loop
    @end
    '<i>De verbinding in 3D met de ingevoerde maten. Bij een hoekstaal is de breedte van de benen niet ingevoerd: die volgt uit de doorsnede. Draai het beeld met de muis.</i>
    #show
    #hide
    γ_M0 = 1.0
    γ_M2 = 1.25
    //@nb γ_M0 6.1(1)
    //@nb γ_M2 2.2(2)
    'Bouttabel: d | A_s (mm²), spanningsdoorsnede.
    bouttabel = [12; 16; 20; 22; 24; 27; 30; 36 | 84.3; 157; 245; 303; 353; 459; 561; 817]
    A_s = hlookup(bouttabel; bout; 1; 2)*(1 mm^2)
    A_b = if(vlak ≡ 1; A_s; π*d_b^2/4)
    f_ub = floor(klasse/10)*100*(1 N/mm^2)
    α_v = if(vlak ≡ 2; 0.6; if(klasse ≡ 109; 0.5; if(klasse ≡ 68; 0.5; 0.6)))
    n_b = n_1*n_2
    L_j = (n_1 - 1)*p_1
    β_Lf = if(L_j > 15*d_b; min(1; max(0.75; 1 - (L_j - 15*d_b)/(200*d_b))); 1)
    'Stuik: α_b aan het einde en in het midden, k_1 voor een randlijn en een binnenlijn.
    k_r = if(n_2 > 1; min(2.8*e_2/d_0 - 1.7; 1.4*p_2/d_0 - 1.7; 2.5); min(2.8*e_2/d_0 - 1.7; 2.5))
    k_i = if(n_2 > 1; min(1.4*p_2/d_0 - 1.7; 2.5); 2.5)
    t_tot = n_st*t_st
    'Een enkelsnedige verbinding met één boutrij, dus één bout in de krachtrichting: de stuik is begrensd (3.6.1(10)).
    enkel = bool(n_st ≡ 1)*bool(n_1 ≡ 1)
    grens1(F; tt) = if(enkel ≡ 1; min(F; 1.5*f_u*d_b*tt/γ_M2); F)
    Fb(αb; k1; tt) = k1*αb*f_u*d_b*tt/γ_M2
    n_r = min(n_2; 2)
    n_i = n_2 - n_r
    #show

    # 2. Bouten: afschuiving en stuik

    f_y'<span class="kolom-4"></span>'
    f_u'<span class="kolom-4"></span>'
    f_ub'<span class="kolom-4"></span>'
    A_b', afschuifvlak<span class="kolom-4"></span>'
    F_v,Rd = α_v*f_ub*A_b/γ_M2 to kN', tabel 3.4, per afschuifvlak'
    #if L_j > 15*d_b
        β_Lf', lange verbinding, (3.5)'
    #end if
    F_v,b = n_st*β_Lf*F_v,Rd to kN', afschuiving per bout<span class="alleen-scherm">, met het aantal afschuifvlakken</span>'
    α_b,e = min(e_1/(3*d_0); f_ub/f_u; 1)', eindbout staaf, tabel 3.4'
    α_b,es = min(e_1s/(3*d_0); f_ub/f_u; 1)', eindbout schetsplaat'
    #if n_1 > 1
        α_b,i = min(p_1/(3*d_0) - 1/4; f_ub/f_u; 1)', binnenbout'
    #else
        #hide
        α_b,i = 1
        #show
    #end if
    #hide
    k_1 = k_r
    k_1,s = k_i
    #show
    k_1', staaf, randlijn<span class="alleen-scherm">: de kleinste van 2,8e<sub>2</sub>/d<sub>0</sub> − 1,7, 1,4p<sub>2</sub>/d<sub>0</sub> − 1,7 en 2,5</span><span class="kolom-2"></span>'
    k_1,s', schetsplaat<span class="alleen-scherm"> en binnenlijnen: de rand ligt ver weg</span><span class="kolom-2"></span>'
    #if enkel ≡ 1
        F_b,e = min(k_1*α_b,e*f_u*d_b*t_tot/γ_M2; 1.5*f_u*d_b*t_tot/γ_M2) to kN', stuik staaf, eindbout<span class="alleen-scherm">, begrensd volgens 3.6.1(10)</span>'
        F_bs,e = min(k_1,s*α_b,es*f_u*d_b*t_s/γ_M2; 1.5*f_u*d_b*t_s/γ_M2) to kN', stuik schetsplaat, eindbout'
    #else
        F_b,e = k_1*α_b,e*f_u*d_b*t_tot/γ_M2 to kN', stuik staaf, eindbout'
        F_bs,e = k_1,s*α_b,es*f_u*d_b*t_s/γ_M2 to kN', stuik schetsplaat, eindbout'
    #end if
    #if n_1 > 1
        F_b,i = k_1*α_b,i*f_u*d_b*t_tot/γ_M2 to kN', stuik staaf, binnenbout'
        F_bs,i = k_1,s*α_b,i*f_u*d_b*t_s/γ_M2 to kN', stuik schetsplaat, binnenbout'
    #end if
    #hide
    'Per bout de kleinste stuikweerstand van staaf en schetsplaat. Positie A: eindbout van de staaf; B: eindbout van de schetsplaat; M: ertussen.
    R_A(k1) = if(n_1 > 1; min(Fb(α_b,e; k1; t_tot); Fb(α_b,i; k_i; t_s)); min(grens1(Fb(α_b,e; k1; t_tot); t_tot); grens1(Fb(α_b,es; k_i; t_s); t_s)))
    R_B(k1) = min(Fb(α_b,i; k1; t_tot); Fb(α_b,es; k_i; t_s))
    R_M(k1) = min(Fb(α_b,i; k1; t_tot); Fb(α_b,i; k_i; t_s))
    lijn(k1) = R_A(k1) + if(n_1 > 1; R_B(k1) + (n_1 - 2)*R_M(k1); 0 kN)
    lijn_min(k1) = if(n_1 > 2; min(R_A(k1); R_B(k1); R_M(k1)); if(n_1 > 1; min(R_A(k1); R_B(k1)); R_A(k1)))
    lijn_max(k1) = if(n_1 > 2; max(R_A(k1); R_B(k1); R_M(k1)); if(n_1 > 1; max(R_A(k1); R_B(k1)); R_A(k1)))
    F_bmax = if(n_i > 0; max(lijn_max(k_r); lijn_max(k_i)); lijn_max(k_r))
    #show
    ΣF_b = n_r*lijn(k_r) + n_i*lijn(k_i) to kN', som van de stuikweerstanden<span class="alleen-scherm">, per bout de kleinste van staaf en schetsplaat</span><span class="alleen-scherm"></span>'
    ΣF_b', som van de stuikweerstanden<span class="alleen-afdruk"></span><span class="kolom-2"></span>'
    F_b,min = if(n_i > 0; min(lijn_min(k_r); lijn_min(k_i)); lijn_min(k_r)) to kN', kleinste stuikweerstand van een bout<span class="alleen-scherm"></span>'
    F_b,min', kleinste stuikweerstand<span class="alleen-afdruk"></span><span class="kolom-2"></span>'
    #if F_v,b ≥ F_bmax
        F_Rd = ΣF_b to kN', boutgroep, 3.7<span class="alleen-scherm">: de afschuiving is bij elke bout ten minste de stuik</span>'
    #else
        F_Rd = n_b*min(F_v,b; F_b,min) to kN', boutgroep, 3.7<span class="alleen-scherm">: het aantal bouten maal de kleinste weerstand</span>'
    #end if
    UC_bout = N_Ed/F_Rd', boutgroep'

    # 3. Staaf: bruto en netto doorsnede

    #if been ≡ 2
        A_eq = min(A_st; (2*b_k - t_st)*t_st)', gelijkbenig hoekstaal met het korte been, 3.10.3(2)'
    #else
        #hide
        A_eq = A_st
        #show
    #end if
    #hide
    A_net = A_eq - n_2*d_0*t_st
    N_st = N_Ed/n_st
    β_2 = min(0.7; max(0.4; 0.4 + 0.3*(p_1 - 2.5*d_0)/(2.5*d_0)))
    β_3 = min(0.7; max(0.5; 0.5 + 0.2*(p_1 - 2.5*d_0)/(2.5*d_0)))
    #show
    N_pl,Rd = A_st*f_y/γ_M0 to kN', (6.6) van EN 1993-1-1, per staaf'
    A_net', netto doorsnede<span class="kolom-2"></span>'
    #if staaf ≡ 1
        N_u,Rd = 0.9*A_net*f_u/γ_M2 to kN', (6.7) van EN 1993-1-1'
    #else if n_1 ≡ 1
        N_u,Rd = 2.0*(e_2 - 0.5*d_0)*t_st*f_u/γ_M2 to kN', (3.11), één bout'
    #else if n_1 ≡ 2
        β_2', tabel 3.8<span class="kolom-2"></span>'
        N_u,Rd = β_2*A_net*f_u/γ_M2 to kN', (3.12), twee bouten'
    #else
        β_3', tabel 3.8<span class="kolom-2"></span>'
        N_u,Rd = β_3*A_net*f_u/γ_M2 to kN', (3.13), drie of meer bouten'
    #end if
    UC_br = N_st/N_pl,Rd', bruto doorsnede'
    UC_net = N_st/N_u,Rd', netto doorsnede'

    # 4. Blokafscheuring

    #hide
    l_v = e_1 + (n_1 - 1)*p_1 - (n_1 - 0.5)*d_0
    l_vs = e_1s + (n_1 - 1)*p_1 - (n_1 - 0.5)*d_0
    #show
    #if staaf ≡ 1
        A_nt = min((n_2 - 1)*(p_2 - d_0); 2*e_2 - d_0)*t_st', op trek<span class="alleen-scherm">: tussen de buitenste boutlijnen, of van die lijnen naar de twee randen als dat minder is</span>'
        A_nv = 2*l_v*t_st', op afschuiving, langs de buitenste lijnen'
        V_eff,Rd = f_u*A_nt/γ_M2 + f_y*A_nv/(sqrt(3)*γ_M0) to kN', (3.9), staaf'
    #else
        A_nt = (e_2 - d_0/2)*t_st', op trek, van de boutlijn naar de rand'
        A_nv = l_v*t_st', op afschuiving, langs de boutlijn'
        V_eff,Rd = 0.5*f_u*A_nt/γ_M2 + f_y*A_nv/(sqrt(3)*γ_M0) to kN', (3.10), excentrisch'
    #end if
    UC_blok = N_st/V_eff,Rd', blokafscheuring in de staaf'
    A_nt,s = (n_2 - 1)*(p_2 - d_0)*t_s', schetsplaat, op trek'
    A_nv,s = 2*l_vs*t_s', schetsplaat, op afschuiving'
    V_eff,s = f_u*A_nt,s/γ_M2 + f_y*A_nv,s/(sqrt(3)*γ_M0) to kN', (3.9), schetsplaat'
    UC_blok,s = N_Ed/V_eff,s', blokafscheuring in de schetsplaat'

    # 5. Afstanden

    #hide
    UC_afst = max(1.2*d_0/e_1; 1.2*d_0/e_1s; 1.2*d_0/e_2; if(n_1 > 1; 2.2*d_0/p_1; 0); if(n_2 > 1; 2.4*d_0/p_2; 0))
    UC_hoogst = max(UC_bout; UC_br; UC_net; UC_blok; UC_blok,s; UC_afst)
    #show
    e_2', randafstand in de staaf<span class="kolom-2"></span>'
    UC_afst'<span class="alleen-scherm">, kleinste afstanden uit tabel 3.3: e ≥ 1,2d<sub>0</sub>, p<sub>1</sub> ≥ 2,2d<sub>0</sub>, p<sub>2</sub> ≥ 2,4d<sub>0</sub></span><span class="kolom-2"></span>'

    # 6. Samenvatting

    '<table style="width:100%; border-collapse:collapse; font-size:0.9em; line-height:1.15;">
    '<tr style="border-bottom:2px solid #374151;"><th style="text-align:left; padding:2px 8px;">Toets</th><th style="text-align:left; padding:2px 8px;">Artikel</th><th style="text-align:right; padding:2px 8px;">UC</th><th style="text-align:left; padding:2px 8px;">Uitkomst</th></tr>
    '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Boutgroep, afschuiving en stuik</td><td style="padding:1px 8px;">3.6.1, 3.7, 3.8</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_bout)'">'ru(UC_bout)'</td><td style="padding:1px 8px; color:'kleur(UC_bout)'">'oordeel(UC_bout)'</td></tr>
    '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Bruto doorsnede van de staaf</td><td style="padding:1px 8px;">EN 1993-1-1, 6.2.3</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_br)'">'ru(UC_br)'</td><td style="padding:1px 8px; color:'kleur(UC_br)'">'oordeel(UC_br)'</td></tr>
    #if staaf ≡ 1
        '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Netto doorsnede van de staaf</td><td style="padding:1px 8px;">EN 1993-1-1, 6.2.3</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_net)'">'ru(UC_net)'</td><td style="padding:1px 8px; color:'kleur(UC_net)'">'oordeel(UC_net)'</td></tr>
    #else
        '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Netto doorsnede van het hoekstaal</td><td style="padding:1px 8px;">3.10.3</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_net)'">'ru(UC_net)'</td><td style="padding:1px 8px; color:'kleur(UC_net)'">'oordeel(UC_net)'</td></tr>
    #end if
    '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Blokafscheuring in de staaf</td><td style="padding:1px 8px;">3.10.2</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_blok)'">'ru(UC_blok)'</td><td style="padding:1px 8px; color:'kleur(UC_blok)'">'oordeel(UC_blok)'</td></tr>
    '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Blokafscheuring in de schetsplaat</td><td style="padding:1px 8px;">3.10.2</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_blok,s)'">'ru(UC_blok,s)'</td><td style="padding:1px 8px; color:'kleur(UC_blok,s)'">'oordeel(UC_blok,s)'</td></tr>
    '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Eind-, rand- en hartafstanden</td><td style="padding:1px 8px;">tabel 3.3</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_afst)'">'ru(UC_afst)'</td><td style="padding:1px 8px; color:'kleur(UC_afst)'">'oordeel(UC_afst)'</td></tr>
    '</table>

    UC_max = ru(UC_hoogst)'<span class="alleen-scherm"></span>'
    UC_max'<span class="alleen-afdruk"></span>'
    #if UC_hoogst > 1
        '<span class="alleen-scherm"><b>Maatgevende UC = 'UC_max'</b></span><span class="oordeel" style="color: red"> > 1.0 → <b>Verbinding voldoet niet</b></span>
    #else
        '<span class="alleen-scherm"><b>Maatgevende UC = 'UC_max'</b></span><span class="oordeel" style="color: green"> ≤ 1.0 → <b>Verbinding voldoet</b></span>
    #end if
    'Buiten dit blad: de doorsnede en de stabiliteit van de schetsplaat zelf, de las of bouten van de schetsplaat aan de constructie, voorgespannen bouten (categorie B en C), de grootste afstanden uit tabel 3.3, vermoeiing en brand.
#else
    # 2. Invoercontrole
    #if ok_maten ≡ 0
        '<span style="color:#b91c1c">Ongeldig: de dikten en de vloeigrens moeten groter zijn dan 0, de doorsnede groter dan de gaten, en de treksterkte niet kleiner dan de vloeigrens.</span>
    #end if
    #if ok_been ≡ 0
        '<span style="color:#b91c1c">Ongeldig: het korte been moet breder zijn dan de afstand van de boutlijn tot de rand, met een netto doorsnede groter dan 0.</span>
    #end if
    #if ok_bout ≡ 0
        '<span style="color:#b91c1c">Ongeldig: het gat moet groter zijn dan de bout, de aantallen heel en ten minste 1, en de gaten moeten binnen de staaf vallen zonder elkaar te raken.</span>
    #end if
    #if ok_last ≡ 0
        '<span style="color:#b91c1c">Ongeldig: de trekkracht moet groter zijn dan 0.</span>
    #end if
    #if ok_gat ≡ 0
        '<span style="color:#b91c1c">Ongeldig: het gat is ruimer dan een normaal gat (1 mm bij M12, 2 mm tot en met M24, 3 mm daarboven). Te ruime gaten en sleufgaten vallen buiten dit blad.</span>
    #end if
    '<span class="oordeel" style="color:#b91c1c"><b>Eindoordeel: ongeldige invoer, niet getoetst</b></span>
#end if
`;
