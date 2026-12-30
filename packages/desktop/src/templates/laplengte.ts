/**
 * Verankerings- en overlappingslengte van betonstaal B500 volgens NEN-EN 1992-1-1 met de
 * Nederlandse nationale bijlage: 8.4.2 (aanhechtsterkte), 8.4.3 (basislengte), 8.4.4
 * (rekenwaarde van de verankeringslengte, tabel 8.2) en 8.7.3 (overlappingslengte, tabel 8.3).
 *
 * Toepassingsgebied, aannames en wat er niet in zit staan in docs/laplengte.md, de
 * handberekeningen in scripts/check-laplengte.mjs.
 *
 * Geen oordeel: de uitkomst is een lengte, geen toets. Het blad geeft de rekenwaarde en de
 * maat om toe te passen, naar boven afgerond op 10 mm.
 *
 * α_3 en α_4 staan op 1,0: geen bijdrage van dwarswapening, aan de veilige kant. c_d is de
 * kleinste van a/2 en c, voor elke vorm; bij een lus mag de norm alleen c nemen, en dat is
 * nooit kleiner.
 *
 * De tabel per diameter rekent met dezelfde regels als het blad, in kale getallen (mm en
 * N/mm²) en bij volle benutting. Op papier beknopt: invoer en uitkomsten in kolommen, de
 * formules en de uitleg alleen op het scherm.
 */

export const laplengte = `"Verankerings- en overlappingslengte — betonstaal volgens EN 1992-1-1

'<i>Rekenwaarde van de verankeringslengte l<sub>bd</sub> (8.4) en van de overlappingslengte l<sub>0</sub> (8.7.3) van een staaf B500 in beton, met de maat om toe te passen en een tabel per diameter.</i><span class="alleen-scherm"></span>

#hide
'Naar boven op 10 mm; eerst op 0,001 mm afgerond, zodat 480,0000001 geen 490 wordt.
op10(l) = ceil(round(l; 3)/10)*10
#show

# 1. Invoer

@select betonklasse "Betonsterkteklasse"
  C30/37 = 30
  C20/25 = 20
  C25/30 = 25
  C35/45 = 35
  C40/50 = 40
  C45/55 = 45
  C50/60 = 50
@end
@select diameter "Staafdiameter"
  ø16 = 16
  ø6 = 6
  ø8 = 8
  ø10 = 10
  ø12 = 12
  ø20 = 20
  ø25 = 25
  ø32 = 32
  ø40 = 40
@end
@select aanhechting "Aanhechtingsomstandigheden"
  Goed = 1
  Slecht = 2
@end
@select belasting "Staaf op"
  Trek = 1
  Druk = 2
@end
@select vorm "Vorm van de verankering"
  Recht = 1
  Haak, bocht of lus = 2
@end
@select gestoten "Gestoten staven in één doorsnede"
  Minder dan 25 % = 1
  33 % = 2
  50 % = 3
  Meer dan 50 % = 4
@end
c = ?{35}*(mm)', betondekking<span class="alleen-scherm">, de kleinste: naar de zijkant en naar de onder- of bovenkant (figuur 8.3)</span><span class="kolom-2"></span>'
a = ?{100}*(mm)', vrije afstand tussen de staven<span class="alleen-scherm"> (figuur 8.3)</span><span class="kolom-2"></span>'
u_s = ?{1}', benutting σ<sub>sd</sub>/f<sub>yd</sub><span class="alleen-scherm">, of A<sub>s,nodig</sub>/A<sub>s,aanwezig</sub>; 1 = volle benutting</span><span class="kolom-2"></span>'
p = ?{0}*(N/mm^2)', dwarsdruk<span class="alleen-scherm"> in de uiterste grenstoestand, langs de verankering; 0 = geen</span><span class="kolom-2"></span>'

#hide
invoer_ok = bool(c > 0 mm)*bool(a > 0 mm)*bool(u_s ≥ 0)*bool(u_s ≤ 1)*bool(p ≥ 0 N/mm^2)
#show

#if invoer_ok ≡ 1
    #hide
    'Tabel 3.1: f_ck | f_ctk;0,05, in N/mm².
    betontabel = [20; 25; 30; 35; 40; 45; 50 | 1.5; 1.8; 2.0; 2.2; 2.5; 2.7; 2.9]
    ø = diameter*(1 mm)
    f_ctk = hlookup(betontabel; betonklasse; 1; 2)*(1 N/mm^2)
    f_yk = 500 N/mm^2
    γ_c = 1.5
    //@nb γ_c 2.4.2.4(1)
    γ_s = 1.15
    //@nb γ_s 2.4.2.4(1)
    α_ct = 1.0
    //@nb α_ct 3.1.6(2)
    trek = bool(belasting ≡ 1)
    haak = bool(vorm ≡ 2)
    η_1 = if(aanhechting ≡ 1; 1.0; 0.7)
    η_2 = if(diameter ≤ 32; 1.0; (132 - diameter)/100)
    #show

    # 2. Aanhechtsterkte en basislengte

    ø', staafdiameter<span class="kolom-3"></span>'
    f_ctk', tabel 3.1<span class="alleen-scherm">, f<sub>ctk;0,05</sub></span><span class="kolom-3"></span>'
    f_ctd = α_ct*f_ctk/γ_c', 3.1.6(2)<span class="alleen-scherm"></span>'
    f_ctd', 3.1.6(2)<span class="alleen-afdruk"></span><span class="kolom-3"></span>'
    η_1', 8.4.2(2)<span class="alleen-scherm">, 1,0 bij goede aanhechting en 0,7 in alle andere gevallen (figuur 8.2)</span><span class="kolom-3"></span>'
    η_2', 8.4.2(2)<span class="alleen-scherm">, 1,0 tot en met ø32, daarboven (132 − ø)/100</span><span class="kolom-3"></span>'
    f_bd = 2.25*η_1*η_2*f_ctd', (8.2)<span class="alleen-scherm"></span>'
    f_bd', (8.2)<span class="alleen-afdruk"></span><span class="kolom-3"></span>'
    f_yd = f_yk/γ_s to N/mm^2', B500<span class="alleen-scherm"></span>'
    f_yd', B500<span class="alleen-afdruk"></span><span class="kolom-3"></span>'
    σ_sd = u_s*f_yd', staalspanning<span class="alleen-scherm"> op de plaats vanwaar de verankering wordt gemeten</span><span class="alleen-scherm"></span>'
    σ_sd', staalspanning<span class="alleen-afdruk"></span><span class="kolom-3"></span>'
    l_b,rqd = ø/4*σ_sd/f_bd to mm', (8.3)<span class="alleen-scherm">, basislengte</span><span class="alleen-scherm"></span>'
    l_b,rqd', (8.3)<span class="alleen-afdruk"></span><span class="kolom-3"></span>'
    '<i>α<sub>ct</sub> = 1,0, γ<sub>c</sub> = 1,5 en γ<sub>s</sub> = 1,15: de aanbevolen waarden, die de Nederlandse nationale bijlage overneemt.</i><span class="alleen-scherm"></span>

    # 3. Factoren

    c_d = min(a/2; c)', figuur 8.3<span class="alleen-scherm"></span>'
    c_d', figuur 8.3<span class="alleen-afdruk"></span><span class="kolom-3"></span>'
    #hide
    c_ø = c_d/ø
    α_2o = if(haak ≡ 1; 1 - 0.15*(c_ø - 3); 1 - 0.15*(c_ø - 1))
    α_1 = if(trek*haak ≡ 1; if(c_ø > 3; 0.7; 1.0); 1.0)
    α_2 = if(trek ≡ 1; min(1; max(0.7; α_2o)); 1.0)
    α_3 = 1.0
    α_4 = 1.0
    α_5 = if(trek ≡ 1; min(1; max(0.7; 1 - 0.04*p/(1 N/mm^2))); 1.0)
    α_6 = if(gestoten ≡ 1; 1.0; if(gestoten ≡ 2; 1.15; if(gestoten ≡ 3; 1.4; 1.5)))
    #show
    α_1', vorm<span class="alleen-scherm">, tabel 8.2: 0,7 bij een haak, bocht of lus op trek met c<sub>d</sub> > 3ø, anders 1,0</span><span class="kolom-3"></span>'
    α_2', dekking<span class="alleen-scherm">, tabel 8.2: op trek 1 − 0,15·(c<sub>d</sub> − ø)/ø bij een rechte staaf en 1 − 0,15·(c<sub>d</sub> − 3ø)/ø bij een haak, bocht of lus, tussen 0,7 en 1,0; op druk 1,0</span><span class="kolom-3"></span>'
    α_3', dwarswapening<span class="alleen-scherm">, niet meegerekend: aan de veilige kant</span><span class="kolom-3"></span>'
    α_4', gelaste dwarsstaven<span class="alleen-scherm">, niet meegerekend: aan de veilige kant</span><span class="kolom-3"></span>'
    α_5', dwarsdruk<span class="alleen-scherm">, tabel 8.2: op trek 1 − 0,04·p, tussen 0,7 en 1,0; op druk 1,0</span><span class="kolom-3"></span>'
    α_6', tabel 8.3<span class="alleen-scherm">, naar het percentage gestoten staven: 1,0, 1,15, 1,4 of 1,5</span><span class="kolom-3"></span>'
    α_235 = max(α_2*α_3*α_5; 0.7)', (8.5)<span class="alleen-scherm">, het product α<sub>2</sub>·α<sub>3</sub>·α<sub>5</sub> is ten minste 0,7</span><span class="alleen-scherm"></span>'
    α_235', (8.5)<span class="alleen-afdruk"></span><span class="kolom-3"></span>'
    #if a < max(ø; 20 mm)
        '<span style="color:#b45309">Let op: de vrije afstand is kleiner dan de staafdiameter of 20 mm (8.2(2)). Dit blad rekent geen bundels.</span>
    #end if

    # 4. Verankeringslengte

    #if trek ≡ 1
        l_b,min = max(0.3*l_b,rqd; 10*ø; 100 mm)', (8.6)<span class="alleen-scherm">, op trek</span><span class="alleen-scherm"></span>'
    #else
        l_b,min = max(0.6*l_b,rqd; 10*ø; 100 mm)', (8.7)<span class="alleen-scherm">, op druk</span><span class="alleen-scherm"></span>'
    #end if
    l_b,min', kleinste lengte<span class="alleen-afdruk"></span><span class="kolom-3"></span>'
    l_bd = max(α_1*α_235*α_4*l_b,rqd; l_b,min)', (8.4)<span class="alleen-scherm">, ten minste l<sub>b,min</sub></span><span class="alleen-scherm"></span>'
    l_bd', (8.4)<span class="alleen-afdruk"></span><span class="kolom-3"></span>'
    #hide
    l_bd,toe = op10(l_bd/(1 mm))*(1 mm)
    #show
    l_bd,toe', toe te passen<span class="alleen-scherm">, naar boven afgerond op 10 mm</span><span class="kolom-3"></span>'
    #if haak ≡ 1
        '<i>Bij een haak, bocht of lus is dit de lengte langs de hartlijn van de staaf, met de vorm en de doorndiameter volgens 8.3 en figuur 8.1.</i><span class="alleen-scherm"></span>
    #end if

    # 5. Overlappingslengte

    l_0,min = max(0.3*α_6*l_b,rqd; 15*ø; 200 mm)', (8.11)<span class="alleen-scherm"></span>'
    l_0,min', kleinste lengte<span class="alleen-afdruk"></span><span class="kolom-3"></span>'
    l_0 = max(α_1*α_235*α_6*l_b,rqd; l_0,min)', (8.10)<span class="alleen-scherm">, ten minste l<sub>0,min</sub></span><span class="alleen-scherm"></span>'
    l_0', (8.10)<span class="alleen-afdruk"></span><span class="kolom-3"></span>'
    #hide
    l_0,toe = op10(l_0/(1 mm))*(1 mm)
    #show
    l_0,toe', toe te passen<span class="alleen-scherm">, naar boven afgerond op 10 mm</span><span class="kolom-3"></span>'
    '<i>De verspringing van de stoten, de vrije afstand tussen gestoten staven en de dwarswapening in de overlappingszone (8.7.2 en 8.7.4) toetst dit blad niet.</i><span class="alleen-scherm"></span>

    # 6. Tabel per diameter

    #hide
    'Dezelfde regels in kale getallen, mm en N/mm², bij volle benutting. Tot en met ø32 is η_2 = 1.
    c_k = c_d/(1 mm)
    r_k = f_yd/(2.25*η_1*f_ctd)
    k_min = if(trek ≡ 1; 0.3; 0.6)
    t_rqd(d) = d/4*r_k
    t_a1(d) = if(trek*haak ≡ 1; if(c_k > 3*d; 0.7; 1.0); 1.0)
    t_a2(d) = if(trek ≡ 1; min(1; max(0.7; if(haak ≡ 1; 1 - 0.15*(c_k - 3*d)/d; 1 - 0.15*(c_k - d)/d))); 1.0)
    t_a235(d) = max(t_a2(d)*α_3*α_5; 0.7)
    t_bd(d) = max(t_a1(d)*t_a235(d)*α_4*t_rqd(d); k_min*t_rqd(d); 10*d; 100)
    t_0(d) = max(t_a1(d)*t_a235(d)*α_6*t_rqd(d); 0.3*α_6*t_rqd(d); 15*d; 200)
    D_t = [8; 10; 12; 16; 20; 25; 32]
    #show
    'Bij volle benutting (σ<sub>sd</sub> = f<sub>yd</sub>), met de betonklasse, de omstandigheden, c, a en p van hierboven; l<sub>bd</sub> en l<sub>0</sub> naar boven afgerond op 10 mm.
    '<table style="width:60%; border-collapse:collapse; font-size:0.9em; line-height:1.15;">
    '<tr style="border-bottom:2px solid #374151;"><th style="text-align:left; padding:2px 8px;">ø (mm)</th><th style="text-align:right; padding:2px 8px;">l<sub>b,rqd</sub> (mm)</th><th style="text-align:right; padding:2px 8px;">l<sub>bd</sub> (mm)</th><th style="text-align:right; padding:2px 8px;">l<sub>0</sub> (mm)</th></tr>
    #for i = 1 : 7
        '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">'D_t.(i)'</td><td style="padding:1px 8px; text-align:right;">'round(t_rqd(D_t.(i)); 0)'</td><td style="padding:1px 8px; text-align:right; font-weight:700;">'op10(t_bd(D_t.(i)))'</td><td style="padding:1px 8px; text-align:right; font-weight:700;">'op10(t_0(D_t.(i)))'</td></tr>
    #loop
    '</table>
    '<i class="ook-afdruk">α<sub>3</sub> = α<sub>4</sub> = 1,0: dwarswapening en gelaste dwarsstaven tellen niet mee. Geen bundels, geen gelaste verankeringen en geen aanvullende regels voor staven boven ø32 (8.8).</i>
#else
    # 2. Invoercontrole
    '<span style="color:#b91c1c">Ongeldig: de betondekking en de vrije afstand moeten groter zijn dan 0, de benutting ligt tussen 0 en 1 en de dwarsdruk mag niet negatief zijn.</span>
    '<span class="oordeel" style="color:#b91c1c"><b>Eindoordeel: ongeldige invoer, niet getoetst</b></span>
#end if
`;
