/**
 * Lesblad: de diepgang en de stabiliteit van een drijvende woning op een betonnen bak.
 *
 * Bedoeld om in te sluiten op een leerpagina (docs/insluiten.md): de lezer verandert de
 * maten en gewichten en ziet de woning in de doorsnede dieper zakken of scheef gaan.
 *
 * Alleen natuurkunde: de wet van Archimedes voor de diepgang, en het metacentrum voor de
 * aanvangsstabiliteit (GM = KB + BM − KG, met BM = I/V). Geen toets aan een norm: de eisen
 * aan vrijboord en scheefstand verschillen per project en staan er niet in. Alle
 * gewichten en hoogten zijn invoer.
 */

export const drijvendeWoning = `"Drijvende woning — diepgang en stabiliteit

'<i>Een woning op een holle betonnen bak drijft omdat de bak evenveel water opzij duwt als de hele woning weegt. Verander hieronder de maten en de gewichten en kijk wat er met de diepgang, het vrijboord en de scheefstand gebeurt. De tekening beweegt mee.</i>

# 1. Invoer

## 1.1 De betonnen bak

L = ?{12}*(m)', lengte van de bak'
B = ?{7}*(m)', breedte van de bak'
H = ?{2}*(m)', hoogte van de bak'
t_w = ?{200}*(mm)', dikte van de wanden'
t_v = ?{250}*(mm)', dikte van de bodem'
γ_b = ?{25}*(kN/m^3)', volumegewicht van gewapend beton'

## 1.2 De woning en de belasting

G_op = ?{350}*(kN)', gewicht van de woning op de bak'
z_op = ?{3.2}*(m)', hoogte van het zwaartepunt van de woning, gemeten vanaf de onderkant van de bak'
q = ?{1}*(kN/m^2)', gelijkmatig verdeelde last op de vloer: inrichting en bewoners'
P = ?{20}*(kN)', extra last aan één kant, bijvoorbeeld een groep mensen op het terras'
e = ?{3}*(m)', afstand van die last tot het midden van de bak'

@select water "Soort water"
  Zoet water = 1000
  Zout water = 1025
@end

## 1.3 Beton en wapening

@select betonklasse "Betonsterkteklasse"
  C30/37 = 30
  C25/30 = 25
  C35/45 = 35
  C40/50 = 40
@end
c_nom = ?{35}*(mm)', betondekking, volgens de milieuklasse van het project'
@select wap_soort "Soort wapening"
  Netten = 1
  Maatwerkstaven = 2
@end
#if wap_soort ≡ 1
@select net "Net: staafdiameter en afstand, in beide richtingen"
  ø12-100 = 12100
  ø8-150 = 8150
  ø10-150 = 10150
  ø10-100 = 10100
  ø12-150 = 12150
@end
l_net = ?{5000}*(mm)', lengte van een net, de maat van de leverancier'
b_net = ?{2150}*(mm)', breedte van een net, de maat van de leverancier'
o_net = ?{500}*(mm)', overlap van de netten; toets die met de module Verankerings- en overlappingslengte'
#else
ø_x = ?{12}*(mm)', staafdiameter van de staven in de lengte (x)'
s_x = ?{100}*(mm)', hart-op-hartafstand van de staven in de lengte'
ø_y = ?{12}*(mm)', staafdiameter van de staven dwars (y)'
s_y = ?{100}*(mm)', hart-op-hartafstand van de staven dwars'
#end if
@select wap_wand "Wapening van de wanden"
  Zoals de bodem = 1
  Eigen staven = 2
@end
#if wap_wand ≡ 2
ø_h = ?{12}*(mm)', staafdiameter van de liggende staven in de wanden'
s_h = ?{100}*(mm)', hart-op-hartafstand van de liggende staven'
ø_v = ?{12}*(mm)', staafdiameter van de staande staven in de wanden'
s_v = ?{100}*(mm)', hart-op-hartafstand van de staande staven'
#end if
@select wandkop "Bovenrand van de wanden"
  Vrij = 0
  Gesteund door de vloer van de woning = 1
@end

## 1.4 Transport over water

@select transport "Transport met een duwboot"
  Meerekenen = 1
  Niet meerekenen = 0
@end
#if transport ≡ 1
v_t = ?{12}*(km/h)', vaarsnelheid ten opzichte van de wal'
v_s = ?{0}*(km/h)', stroming van het water tegen de vaarrichting in'
k_d = ?{1.5}', toeslag op de duwkracht voor optrekken, remmen, golven en kleine stoten; een aanname, stem af met de vervoerder'
z_d = ?{1.4}*(m)', hoogte van het midden van de duwblokken boven de onderkant van de bak'
a_d = ?{3}*(m)', hart-op-hartafstand van de twee duwblokken'
b_d = ?{0.5}*(m)', breedte van een duwblok'
h_d = ?{0.6}*(m)', hoogte van een duwblok'
#end if

#hide
invoer_ok = bool(L > 0 m)*bool(B > 0 m)*bool(H > 0 m)*bool(t_w > 0 mm)*bool(t_v > 0 mm)*bool(2*t_w < B)*bool(t_v < H)
#show

#if invoer_ok ≡ 1

    # 2. Het gewicht

    '<i>Eerst tellen we alles op wat de bak moet dragen: het beton van de bak zelf, de woning, de last op de vloer en de extra last aan één kant.</i>

    V_bak = L*B*t_v + 2*t_w*(L + B - 2*t_w)*(H - t_v) to m^3', volume beton: bodem plus vier wanden'
    G_bak = γ_b*V_bak to kN', gewicht van de bak'
    Q = q*L*B to kN', last op de vloer'
    W = G_bak + G_op + Q + P to kN', totaal gewicht'

    # 3. De diepgang

    '<i>De wet van Archimedes: een drijvend voorwerp zakt zo ver weg dat het gewicht van het verplaatste water gelijk is aan zijn eigen gewicht. Bij een rechthoekige bak is het verplaatste volume L × B × T, dus T = W / (γ<sub>w</sub> × L × B).</i>

    #hide
    ρ_w = water*(1 kg/m^3)
    #show
    ρ_w', dichtheid van het water'
    γ_w = ρ_w*(9.81 m/s^2) to kN/m^3', gewicht van een kubieke meter water'
    T = W/(γ_w*L*B) to m', diepgang: hoe diep de bak in het water ligt'
    f = H - T to m', vrijboord: hoeveel bak er boven water uitsteekt'

    #if T ≥ H
        '<b style="color:#b91c1c">De bak is te zwaar belast: de diepgang is groter dan de hoogte van de bak, dus hij loopt vol en zinkt. Maak de bak groter of de woning lichter.</b>
    #else

        # 4. De stabiliteit

        '<i>Een drijvende woning moet na een duwtje vanzelf weer rechtop gaan staan. Dat hangt af van drie punten op de hartlijn, gemeten vanaf de kiel K (de onderkant van de bak): het zwaartepunt G van alles samen, het drukkingspunt B (het midden van het verplaatste water) en het metacentrum M. Zolang M boven G ligt, is de metacentrische hoogte GM positief en richt de woning zich weer op.</i>

        #hide
        z_bak = (L*B*t_v*t_v/2 + 2*t_w*(L + B - 2*t_w)*(H - t_v)*(t_v + (H - t_v)/2))/V_bak to m
        #show
        z_bak', zwaartepunt van de bak: de bodem op halve bodemdikte, de wanden op halve wandhoogte, gewogen naar hun volume'
        KG = (G_bak*z_bak + G_op*z_op + (Q + P)*H)/W to m', zwaartepunt van alles samen; de lasten staan op de vloer'
        KB = T/2 to m', drukkingspunt: halverwege de diepgang'
        I_w = L*B^3/12 to m^4', traagheidsmoment van het wateroppervlak om de lengteas'
        V_w = L*B*T to m^3', verplaatst volume water'
        BM = I_w/V_w to m', afstand van het drukkingspunt tot het metacentrum'
        GM = KB + BM - KG to m', metacentrische hoogte'

        '<i>Een brede bak heeft een groot traagheidsmoment en dus een hoog metacentrum: maak B eens kleiner en zie GM dalen. Een hoge, zware woning tilt G op en werkt de andere kant op.</i>

        #if GM ≤ 0 m
            '<b style="color:#b91c1c">GM is niet positief: de woning is instabiel en kantelt. Maak de bak breder of breng het gewicht lager.</b>
        #else

            # 5. Scheefstand door de extra last

            '<i>De last P op afstand e geeft een kantelend moment P × e. De woning gaat zo ver scheef dat het oprichtende moment W × GM × tan φ even groot is.</i>

            t_φ = P*e/(W*GM)', tangens van de hellingshoek'
            #hide
            // In graden, welke hoekeenheid de app ook gebruikt: atan(1) is 45° of π/4.
            φ = atan(t_φ)/atan(1)*45
            #show
            φ', hellingshoek in graden'
            f_laag = f - B/2*t_φ to m', vrijboord aan de lage kant'

            #if f_laag ≤ 0 m
                '<b style="color:#b91c1c">Aan de lage kant komt de rand onder water: verklein de last of de afstand e, of maak de bak hoger.</b>
            #end if

            ## 5.1 De woning in 3D

            #hide
            // Draaien om de lengteas door het midden van de waterlijn, zonder hoekfuncties:
            // cos φ en sin φ uit tan φ. Lokaal: y' dwars, z' omhoog vanaf de waterlijn.
            c_r = 1/sqrt(1 + t_φ^2)
            s_r = t_φ/sqrt(1 + t_φ^2)
            Ln = L/(1 m)
            Bn = B/(1 m)
            Tn = T/(1 m)
            hv = H/(1 m) - Tn
            tw = t_w/(1 m)
            tv = t_v/(1 m)
            hh = max(2*(z_op/(1 m) - H/(1 m)); 1)
            yr(y; z) = y*c_r + z*s_r
            zr(y; z) = z*c_r - y*s_r
            zm = -Tn + tv + (H/(1 m) - tv)/2
            ep = max(min(e/(1 m); Bn/2 - 0.15); -Bn/2 + 0.15)
            #show
            @3d
            eenheid m
            camera iso
            hoogte 340
            raster uit
            assen uit
            // het water rond de bak: vier vlakken op de waterlijn, met een gat waar de bak door het water steekt.
            // Een schuine wand snijdt de waterlijn op y = ±(B/2)/cos φ.
            plaat -3 {{-Bn/2 - 3}} -0.02 {{Ln + 6}} {{3 + Bn/2 - Bn/2/c_r}} 0.02 #7dd3fc
            plaat -3 {{Bn/2/c_r}} -0.02 {{Ln + 6}} {{3 + Bn/2 - Bn/2/c_r}} 0.02 #7dd3fc
            plaat -3 {{-Bn/2/c_r}} -0.02 3 {{Bn/c_r}} 0.02 #7dd3fc
            plaat {{Ln}} {{-Bn/2/c_r}} -0.02 3 {{Bn/c_r}} 0.02 #7dd3fc
            // de bak: bodem en vier wanden, elk een prisma dwars op de lengteas
            balk {{Ln/2}} {{yr(-Bn/2; -Tn + tv/2)}} {{zr(-Bn/2; -Tn + tv/2)}} {{Ln/2}} {{yr(Bn/2; -Tn + tv/2)}} {{zr(Bn/2; -Tn + tv/2)}} {{Ln}} {{tv}} beton
            balk {{Ln/2}} {{yr(-Bn/2; zm)}} {{zr(-Bn/2; zm)}} {{Ln/2}} {{yr(-Bn/2 + tw; zm)}} {{zr(-Bn/2 + tw; zm)}} {{Ln}} {{H/(1 m) - tv}} beton
            balk {{Ln/2}} {{yr(Bn/2 - tw; zm)}} {{zr(Bn/2 - tw; zm)}} {{Ln/2}} {{yr(Bn/2; zm)}} {{zr(Bn/2; zm)}} {{Ln}} {{H/(1 m) - tv}} beton
            balk {{tw/2}} {{yr(-Bn/2 + tw; zm)}} {{zr(-Bn/2 + tw; zm)}} {{tw/2}} {{yr(Bn/2 - tw; zm)}} {{zr(Bn/2 - tw; zm)}} {{tw}} {{H/(1 m) - tv}} beton
            balk {{Ln - tw/2}} {{yr(-Bn/2 + tw; zm)}} {{zr(-Bn/2 + tw; zm)}} {{Ln - tw/2}} {{yr(Bn/2 - tw; zm)}} {{zr(Bn/2 - tw; zm)}} {{tw}} {{H/(1 m) - tv}} beton
            // de woning op de bak
            balk {{Ln/2}} {{yr(-0.35*Bn; hv + hh/2)}} {{zr(-0.35*Bn; hv + hh/2)}} {{Ln/2}} {{yr(0.35*Bn; hv + hh/2)}} {{zr(0.35*Bn; hv + hh/2)}} {{0.9*Ln}} {{hh}} hout
            // de extra last P aan één kant
            pijl {{Ln - 0.3}} {{yr(ep; hv + 1.5)}} {{zr(ep; hv + 1.5)}} {{Ln - 0.3}} {{yr(ep; hv)}} {{zr(ep; hv)}} last
            tekst {{Ln - 0.3}} {{yr(ep; hv + 1.8)}} {{zr(ep; hv + 1.8)}} "P = {{P/(1 kN)}} kN, φ = {{round(φ; 2)}}°"
            @end
            '<i>De woning zoals hij in het water ligt, met de scheefstand die hierboven is berekend. Het blauwe vlak is het water op de waterlijn, om de bak heen: wat eronder zit, is de diepgang. Draai het beeld met de muis, of kies Zij om recht van opzij te kijken; maak P of e groter en zie de woning verder kantelen.</i>

        #end if
    #end if

    # 6. Doorsnede

    #hide
    Ln = L/(1 m)
    Bn = B/(1 m)
    Hn = H/(1 m)
    Tn = min(T/(1 m); Hn)
    hn = max(2*(z_op/(1 m) - Hn); 1)
    s_d = min(380/Bn; 200/(Hn + hn))
    x0 = 240
    yw = 160
    yb = yw + Tn*s_d
    yt = yb - Hn*s_d
    hoek = if(T < H; if(GM > 0 m; atan(P*e/(W*GM))/atan(1)*45; 0); 0)
    kg_y = yb - KG/(1 m)*s_d
    kb_y = yb - T/(2 m)*s_d
    km_y = if(T < H; yb - (T/(2 m) + L*B^3/12/(L*B*T)/(1 m))*s_d; yb)
    xp = x0 + max(min(e/(1 m); Bn/2); -Bn/2)*s_d
    #show
    '<svg viewBox="0 0 480 300" xmlns="http://www.w3.org/2000/svg" style="width:100%; max-width:560px; font-family:sans-serif; font-size:11px;">
    '  <rect x="0" y="'yw'" width="480" height="'300 - yw'" style="fill:#bae6fd"/>
    '  <line x1="0" y1="'yw'" x2="480" y2="'yw'" style="stroke:#0284c7; stroke-width:1.4"/>
    '  <g transform="rotate('hoek' 'x0' 'yw')">
    '    <rect x="'x0 - Bn*s_d/2'" y="'yt'" width="'Bn*s_d'" height="'Hn*s_d'" style="fill:#d6d3d1; stroke:#57534e; stroke-width:1"/>
    '    <rect x="'x0 - Bn*s_d/2 + max(t_w/(1 m)*s_d; 2)'" y="'yt'" width="'Bn*s_d - 2*max(t_w/(1 m)*s_d; 2)'" height="'Hn*s_d - max(t_v/(1 m)*s_d; 2)'" style="fill:#f5f5f4; stroke:#a8a29e; stroke-width:0.6"/>
    '    <rect x="'x0 - Bn*s_d/2 + 0.08*Bn*s_d'" y="'yt - hn*s_d'" width="'0.84*Bn*s_d'" height="'hn*s_d'" style="fill:#fef3c7; stroke:#92400e; stroke-width:1"/>
    '    <line x1="'x0'" y1="'yb + 6'" x2="'x0'" y2="'min(km_y; kg_y) - 14'" style="stroke:#64748b; stroke-width:0.8; stroke-dasharray:6 3"/>
    '    <circle cx="'x0'" cy="'kg_y'" r="4" style="fill:#1e293b"/>
    '    <text x="'x0 + 7'" y="'kg_y + 4'" style="fill:#1e293b">G</text>
    '    <path d="M'xp' 'yt - 34'v28m-5-8 5 8 5-8" style="stroke:#b91c1c; stroke-width:2; fill:none"/>
    '    <text x="'xp + 6'" y="'yt - 24'" style="fill:#b91c1c">P</text>
    '  </g>
    '  <circle cx="'x0'" cy="'kb_y'" r="4" style="fill:#0369a1"/>
    '  <text x="'x0 - 16'" y="'kb_y + 4'" style="fill:#0369a1">B</text>
    '  <circle cx="'x0'" cy="'km_y'" r="4" style="fill:#047857"/>
    '  <text x="'x0 - 16'" y="'km_y + 4'" style="fill:#047857">M</text>
    '  <text x="6" y="'yw - 5'" style="fill:#0369a1">waterlijn</text>
    '  <path d="M'x0 + Bn*s_d/2 + 16' 'yw'V'yb'M'x0 + Bn*s_d/2 + 12' 'yw'h8M'x0 + Bn*s_d/2 + 12' 'yb'h8" style="stroke:#b45309; stroke-width:1; fill:none"/>
    '  <text x="'x0 + Bn*s_d/2 + 22'" y="'(yw + yb)/2 + 4'" style="fill:#b45309">T</text>
    '</svg>

    '<i>Blauw is het water, om de bak heen. G is het zwaartepunt, B het drukkingspunt en M het metacentrum. De woning kantelt om de waterlijn door de extra last P.</i>

    #if T < H

        # 7. Wapening van de bodem

        '<i>Het water drukt de bodem omhoog. De wanden houden de randen van de bodem vast, dus de bodem buigt tussen de wanden door, net als een vloer, maar dan andersom: de trek zit boven, aan de binnenkant. Open FEM Studio rekent de momenten in de bodemplaat uit en daarna, met het drielagenmodel, hoeveel wapening er nodig is.</i>

        #hide
        f_ck = betonklasse*N/mm^2
        f_cm = f_ck + 8 N/mm^2
        E_cm = 22000*((f_cm/MPa)/10)^0.3*N/mm^2
        f_cd = f_ck/1.5
        f_yd = 500 N/mm^2/1.15
        ν_1 = 1 - f_ck/(250 N/mm^2)
        γ_G = if(CC ≡ 1; 1.1; if(CC ≡ 3; 1.3; 1.2))
        γ_Ga = if(CC ≡ 1; 1.2; if(CC ≡ 3; 1.5; 1.35))
        γ_Q = if(CC ≡ 1; 1.35; if(CC ≡ 3; 1.65; 1.5))
        #if wap_soort ≡ 1
            // Een net heeft in beide richtingen dezelfde staaf: de code is diameter·1000 + afstand.
            ø_x = floor(net/1000)*(1 mm)
            ø_y = ø_x
            s_x = mod(net; 1000)*(1 mm)
            s_y = s_x
        #else
            l_net = L
            b_net = B
            o_net = 0 mm
        #end if
        // Het hart van een laag (twee staven op elkaar) ligt gemiddeld op c + ¾·ø_x + ¼·ø_y van de rand.
        a_w = c_nom + 3*ø_x/4 + ø_y/4
        #if wap_wand ≡ 1
            ø_h = ø_x
            s_h = s_x
            ø_v = ø_y
            s_v = s_y
        #end if
        // In de wanden liggen de liggende staven aan de buitenkant van elke laag.
        a_ww = c_nom + 3*ø_h/4 + ø_v/4
        a_sh = 1000*π*(ø_h/(1 mm))^2/(4*s_h/(1 mm))
        a_sv = 1000*π*(ø_v/(1 mm))^2/(4*s_v/(1 mm))
        a_sx = 1000*π*(ø_x/(1 mm))^2/(4*s_x/(1 mm))
        a_sy = 1000*π*(ø_y/(1 mm))^2/(4*s_y/(1 mm))
        p_G = (G_bak + G_op)/(L*B) to kN/m^2
        p_Q = (Q + P)/(L*B) to kN/m^2
        #show
        γ_Gd = max(γ_Ga; γ_G)', belastingfactor permanent (NEN-EN 1990, 6.10a, gevolgklasse van het project)'
        γ_Q', belastingfactor veranderlijk'
        p_G', waterdruk door het blijvende gewicht'
        p_Q', waterdruk door de veranderlijke last'
        #if wap_soort ≡ 1
            'Wapening boven en onder: netten ø'ø_x/(1 mm)' – 'round(s_x/(1 mm))' mm van 'round(l_net/(1 mm))' × 'round(b_net/(1 mm))' mm met 'round(o_net/(1 mm))' mm overlap, dat is 'round(a_sx)' mm²/m per richting.
        #else
            'Wapening boven en onder: maatwerkstaven, in de lengte ø'ø_x/(1 mm)' – 'round(s_x/(1 mm))' mm ('round(a_sx)' mm²/m) en dwars ø'ø_y/(1 mm)' – 'round(s_y/(1 mm))' mm ('round(a_sy)' mm²/m).
        #end if
        'Wapening van de wanden, binnen en buiten: liggend ø'ø_h/(1 mm)' – 'round(s_h/(1 mm))' mm ('round(a_sh)' mm²/m) en staand ø'ø_v/(1 mm)' – 'round(s_v/(1 mm))' mm ('round(a_sv)' mm²/m).

        ## 7.1 De wapening van de bak in 3D

        #hide
        // Buitenkant (waterkant) blauw, binnenkant rood: in de bodem onder en boven, in de wanden buiten en binnen.
        // Per laag de staven in x (afstand s_x) en daarop die in y (afstand s_y).
        z_o1 = c_nom + ø_x/2
        z_o2 = c_nom + ø_x + ø_y/2
        z_b1 = t_v - c_nom - ø_x/2
        z_b2 = t_v - c_nom - ø_x - ø_y/2
        // Netten in de bodem: elk net apart, l_net in x en b_net in y, verschoven met de lengte min de overlap.
        st_x = l_net - o_net
        st_y = b_net - o_net
        p_x = if(L - 2*c_nom > l_net; ceil((L - 2*c_nom - l_net)/st_x); 0)
        p_y = if(B - 2*c_nom > b_net; ceil((B - 2*c_nom - b_net)/st_y); 0)
        x0(i) = c_nom + i*st_x
        x1(i) = min(c_nom + i*st_x + l_net; L - c_nom)
        y0(j) = c_nom + j*st_y
        y1(j) = min(c_nom + j*st_y + b_net; B - c_nom)
        // De wanden: liggende staven op afstand s_h en staande op s_v, aan beide kanten op de dekking.
        d_1 = c_nom + ø_h/2
        d_2 = c_nom + ø_h + ø_v/2
        n_h = floor((H - 2*c_nom)/s_h)
        n_lx = floor((L - 2*c_nom)/s_v)
        n_ly = floor((B - 2*c_nom)/s_v)
        #show
        @3d
        eenheid m
        camera iso
        hoogte 380
        raster uit
        assen uit
        // de bak als omtrek: buitenkant onder en boven, de hoeken en de binnenrand bovenop
        staaf 0 0 0 {{L}} 0 0
        staaf {{L}} 0 0 {{L}} {{B}} 0
        staaf {{L}} {{B}} 0 0 {{B}} 0
        staaf 0 {{B}} 0 0 0 0
        staaf 0 0 {{H}} {{L}} 0 {{H}}
        staaf {{L}} 0 {{H}} {{L}} {{B}} {{H}}
        staaf {{L}} {{B}} {{H}} 0 {{B}} {{H}}
        staaf 0 {{B}} {{H}} 0 0 {{H}}
        staaf 0 0 0 0 0 {{H}}
        staaf {{L}} 0 0 {{L}} 0 {{H}}
        staaf {{L}} {{B}} 0 {{L}} {{B}} {{H}}
        staaf 0 {{B}} 0 0 {{B}} {{H}}
        staaf {{t_w}} {{t_w}} {{H}} {{L - t_w}} {{t_w}} {{H}}
        staaf {{L - t_w}} {{t_w}} {{H}} {{L - t_w}} {{B - t_w}} {{H}}
        staaf {{L - t_w}} {{B - t_w}} {{H}} {{t_w}} {{B - t_w}} {{H}}
        staaf {{t_w}} {{B - t_w}} {{H}} {{t_w}} {{t_w}} {{H}}
        // de bodem
        #if wap_soort ≡ 1
        #for i = 0 : p_x
        #for j = 0 : p_y
        #for k = 0 : floor((y1(j) - y0(j))/s_x)
        staaf {{x0(i)}} {{y0(j) + k*s_x}} {{z_o1}} {{x1(i)}} {{y0(j) + k*s_x}} {{z_o1}} blauw
        staaf {{x0(i)}} {{y0(j) + k*s_x}} {{z_b1}} {{x1(i)}} {{y0(j) + k*s_x}} {{z_b1}} rood
        #loop
        #for k = 0 : floor((x1(i) - x0(i))/s_y)
        staaf {{x0(i) + k*s_y}} {{y0(j)}} {{z_o2}} {{x0(i) + k*s_y}} {{y1(j)}} {{z_o2}} blauw
        staaf {{x0(i) + k*s_y}} {{y0(j)}} {{z_b2}} {{x0(i) + k*s_y}} {{y1(j)}} {{z_b2}} rood
        #loop
        #loop
        #loop
        #else
        #for i = 0 : floor((B - 2*c_nom)/s_x)
        staaf {{c_nom}} {{c_nom + i*s_x}} {{z_o1}} {{L - c_nom}} {{c_nom + i*s_x}} {{z_o1}} blauw
        staaf {{c_nom}} {{c_nom + i*s_x}} {{z_b1}} {{L - c_nom}} {{c_nom + i*s_x}} {{z_b1}} rood
        #loop
        #for j = 0 : floor((L - 2*c_nom)/s_y)
        staaf {{c_nom + j*s_y}} {{c_nom}} {{z_o2}} {{c_nom + j*s_y}} {{B - c_nom}} {{z_o2}} blauw
        staaf {{c_nom + j*s_y}} {{c_nom}} {{z_b2}} {{c_nom + j*s_y}} {{B - c_nom}} {{z_b2}} rood
        #loop
        #end if
        // de vier wanden: liggende staven rondom, dan de staande in de lange en de korte wanden
        #for k = 0 : n_h
        staaf {{c_nom}} {{d_1}} {{c_nom + k*s_h}} {{L - c_nom}} {{d_1}} {{c_nom + k*s_h}} blauw
        staaf {{c_nom}} {{t_w - d_1}} {{c_nom + k*s_h}} {{L - c_nom}} {{t_w - d_1}} {{c_nom + k*s_h}} rood
        staaf {{c_nom}} {{B - d_1}} {{c_nom + k*s_h}} {{L - c_nom}} {{B - d_1}} {{c_nom + k*s_h}} blauw
        staaf {{c_nom}} {{B - t_w + d_1}} {{c_nom + k*s_h}} {{L - c_nom}} {{B - t_w + d_1}} {{c_nom + k*s_h}} rood
        staaf {{d_1}} {{c_nom}} {{c_nom + k*s_h}} {{d_1}} {{B - c_nom}} {{c_nom + k*s_h}} blauw
        staaf {{t_w - d_1}} {{c_nom}} {{c_nom + k*s_h}} {{t_w - d_1}} {{B - c_nom}} {{c_nom + k*s_h}} rood
        staaf {{L - d_1}} {{c_nom}} {{c_nom + k*s_h}} {{L - d_1}} {{B - c_nom}} {{c_nom + k*s_h}} blauw
        staaf {{L - t_w + d_1}} {{c_nom}} {{c_nom + k*s_h}} {{L - t_w + d_1}} {{B - c_nom}} {{c_nom + k*s_h}} rood
        #loop
        #for k = 0 : n_lx
        staaf {{c_nom + k*s_v}} {{d_2}} {{c_nom}} {{c_nom + k*s_v}} {{d_2}} {{H - c_nom}} blauw
        staaf {{c_nom + k*s_v}} {{t_w - d_2}} {{c_nom}} {{c_nom + k*s_v}} {{t_w - d_2}} {{H - c_nom}} rood
        staaf {{c_nom + k*s_v}} {{B - d_2}} {{c_nom}} {{c_nom + k*s_v}} {{B - d_2}} {{H - c_nom}} blauw
        staaf {{c_nom + k*s_v}} {{B - t_w + d_2}} {{c_nom}} {{c_nom + k*s_v}} {{B - t_w + d_2}} {{H - c_nom}} rood
        #loop
        #for k = 0 : n_ly
        staaf {{d_2}} {{c_nom + k*s_v}} {{c_nom}} {{d_2}} {{c_nom + k*s_v}} {{H - c_nom}} blauw
        staaf {{t_w - d_2}} {{c_nom + k*s_v}} {{c_nom}} {{t_w - d_2}} {{c_nom + k*s_v}} {{H - c_nom}} rood
        staaf {{L - d_2}} {{c_nom + k*s_v}} {{c_nom}} {{L - d_2}} {{c_nom + k*s_v}} {{H - c_nom}} blauw
        staaf {{L - t_w + d_2}} {{c_nom + k*s_v}} {{c_nom}} {{L - t_w + d_2}} {{c_nom + k*s_v}} {{H - c_nom}} rood
        #loop
        @end
        '<i>De wapening van de hele bak: blauw aan de buitenkant, waar het water tegen de bak drukt, rood aan de binnenkant. In de bodem zijn de netten of staven getekend zoals gekozen; in de wanden liggen de liggende staven aan de buitenkant van elke laag en de staande daarbinnen, doorgaand getekend. Hieronder toetst het blad eerst de bodem en daarna de wanden. Draai en zoom het beeld met de muis.</i>

        '<i>Het model: de bodem als plaat van L × B, aan de vier randen opgelegd op de wanden. Belastinggeval G is de waterdruk door alles wat blijvend is, met het eigen gewicht van de bodem omlaag; geval Q de waterdruk door de vloerlast en de extra last, gelijk verdeeld. De scheefstand en de vaste inklemming in de wanden zitten er niet in; de inklemming komt bij de wanden aan bod.</i>

        @fem bodem
          materiaal E_cm; 0.2
          maas 0.5 m
          plaat 0; 0; L; B; t_v
          lijnsteun 0; 0; L; 0
          lijnsteun 0; B; L; B
          lijnsteun 0; 0; 0; B
          lijnsteun L; 0; L; B
          geval G
            vlaklast -p_G
            eigengewicht γ_b
          geval Q
            vlaklast -p_Q
          combinatie UGT = γ_Gd*G + γ_Q*Q
          beeld UGT my
        @end

        #hide
        // Zonder antwoord van Open FEM Studio bestaat bodem_UGT_my_min niet: dan is gerekend geen 1.
        gerekend = bool(bodem_UGT_my_min < 0 kN)
        #show

        #if gerekend ≡ 1
            #hide
            // Twee punten: het midden van de bodem (het grootste veldmoment) en vlak bij een hoek (de wringing).
            x_h = 0.25 m
            MX = [fem_waarde(bodem; "UGT"; "mx"; L/2; B/2); fem_waarde(bodem; "UGT"; "mx"; x_h; x_h)]
            MY = [fem_waarde(bodem; "UGT"; "my"; L/2; B/2); fem_waarde(bodem; "UGT"; "my"; x_h; x_h)]
            MXY = [fem_waarde(bodem; "UGT"; "mxy"; L/2; B/2); fem_waarde(bodem; "UGT"; "mxy"; x_h; x_h)]
            #show
            m_y,midden = take(1; MY)', moment dwars op de bak in het midden; negatief is trek boven'
            m_x,midden = take(1; MX)', moment in de lengte in het midden'
            m_xy,hoek = take(2; MXY)', wringend moment bij de hoek'

            #if 4*a_w ≥ t_v
                '<b style="color:#b91c1c">De twee wapeningsnetten passen niet in de bodem:</b> boven en onder samen 'round(4*a_w/(1 mm))' mm, de bodem is 'round(t_v/(1 mm))' mm. Kies een dunnere staaf, minder dekking of een dikkere bodem.
            #else
            @kern wap = solve_native_fem
              per k = 1 : 2
              inputs.kind = "threeLayer"
              inputs.input.forces.nx = 0
              inputs.input.forces.ny = 0
              inputs.input.forces.nxy = 0
              inputs.input.forces.mx = round(take(k; MX)/(1 kN); 3)
              inputs.input.forces.my = round(take(k; MY)/(1 kN); 3)
              inputs.input.forces.mxy = round(take(k; MXY)/(1 kN); 3)
              inputs.input.forces.vx = 0
              inputs.input.forces.vy = 0
              inputs.input.thicknessMm = t_v
              inputs.input.topSkinMm = 2*a_w
              inputs.input.bottomSkinMm = 2*a_w
              inputs.input.topReinforcement.asX = a_sx
              inputs.input.topReinforcement.asY = a_sy
              inputs.input.bottomReinforcement.asX = a_sx
              inputs.input.bottomReinforcement.asY = a_sy
              inputs.input.fcdMpa = f_cd
              inputs.input.fydMpa = f_yd
              inputs.input.nuPrime = ν_1
              inputs.input.compressionModel = "ec2AnnexF"
            @end

            #hide
            ger_w = bool(wap.aantal > 0)
            #show
            #if ger_w ≡ 1
                #hide
                A_bx = max(take(1; wap.result.top.requiredAsXmm2PerM); take(2; wap.result.top.requiredAsXmm2PerM))
                A_by = max(take(1; wap.result.top.requiredAsYmm2PerM); take(2; wap.result.top.requiredAsYmm2PerM))
                A_ox = max(take(1; wap.result.bottom.requiredAsXmm2PerM); take(2; wap.result.bottom.requiredAsXmm2PerM))
                A_oy = max(take(1; wap.result.bottom.requiredAsYmm2PerM); take(2; wap.result.bottom.requiredAsYmm2PerM))
                #show
                '<table style="border-collapse:collapse; font-size:0.9em;">
                '<tr style="border-bottom:1.5px solid #6b7280;"><th style="padding:1px 10px; text-align:left;">Laag</th><th style="padding:1px 10px; text-align:right;">nodig x</th><th style="padding:1px 10px; text-align:right;">aanwezig x</th><th style="padding:1px 10px; text-align:right;">nodig y</th><th style="padding:1px 10px; text-align:right;">aanwezig y</th></tr>
                '<tr><td style="padding:0 10px;">boven (binnenkant)</td><td style="padding:0 10px; text-align:right;">'round(A_bx)'</td><td style="padding:0 10px; text-align:right;">'round(a_sx)'</td><td style="padding:0 10px; text-align:right;">'round(A_by)'</td><td style="padding:0 10px; text-align:right;">'round(a_sy)'</td></tr>
                '<tr><td style="padding:0 10px;">onder (waterkant)</td><td style="padding:0 10px; text-align:right;">'round(A_ox)'</td><td style="padding:0 10px; text-align:right;">'round(a_sx)'</td><td style="padding:0 10px; text-align:right;">'round(A_oy)'</td><td style="padding:0 10px; text-align:right;">'round(a_sy)'</td></tr>
                '</table>
                '<i>In mm² per meter, het grootste van het midden en de hoek. Is er meer nodig dan er ligt, kies dan een dikkere staaf of een kleinere afstand.</i>
                UC_wap = max(A_bx/a_sx; A_by/a_sy; A_ox/a_sx; A_oy/a_sy)', benutting van de wapening'
            #else
                '<b style="color:#b91c1c">Nog niet gerekend.</b> De wapening volgt uit het drielagenmodel van Open FEM Studio en staat hier zodra het antwoord er is.
            #end if
            #end if
        #else
            '<b style="color:#b91c1c">Nog niet gerekend.</b> De momenten in de bodem rekent Open FEM Studio. Dat gebeurt in de desktop-app van Open CalcSheet Studio; in de browser staat hier geen uitkomst.
        #end if

        # 8. Wapening van de wanden

        '<i>Het water drukt de wanden naar binnen, onderaan het hardst. Elke wand zit vast aan de bodem en aan de twee wanden naast hem. Daardoor buigt hij in twee richtingen: staand vanuit de bodem en liggend tussen de hoeken. In de hoeken en onderaan zit de trek aan de waterkant, in het midden van de wand aan de binnenkant.</i>

        #hide
        tan_w = if(GM > 0 m; P*e/(W*GM); 0)
        #show
        d_l = min(T + B/2*abs(tan_w); H) to m', waterdiepte aan de lage kant, met de scheefstand door P'
        p_vd = γ_Gd*p_G + γ_Q*p_Q to kN/m^2', rekenwaarde van de waterdruk onder de bodem'
        p_w = p_vd*d_l/T to kN/m^2', rekenwaarde van de waterdruk onderaan de wand; naar de waterlijn loopt hij recht af naar nul'

        #if 4*a_ww ≥ t_w
            '<b style="color:#b91c1c">De twee wapeningsnetten passen niet in de wand:</b> binnen en buiten samen 'round(4*a_ww/(1 mm))' mm, de wand is 'round(t_w/(1 mm))' mm. Kies een dunnere staaf, minder dekking of een dikkere wand.
        #else

        ## 8.1 Het model van de bak

        '<i>Bodem en wanden als één geheel van platen, stijf aan elkaar. De bak is symmetrisch, dus rekent Open FEM Studio een kwart. De wanden krijgen aan alle kanten de waterdruk van de lage kant; dat is aan de veilige kant. Het gewicht van de woning staat op de bovenrand van de wanden, die daar verticaal vastzit.</i>

        #hide
        // Een kwart: x van het midden (0) naar de korte wand, y van de lange wand (0) naar het midden, z omhoog; alles in m, op de harten van de platen.
        L_k = (L/(1 m) - t_w/(1 m))/2
        B_k = (B/(1 m) - t_w/(1 m))/2
        z_v = t_v/(2 m)
        H_k = H/(1 m) - z_v
        n_i = min(max(ceil(L_k/0.4); 4); 24)
        n_j = min(max(ceil(B_k/0.4); 4); 24)
        n_k = 10
        n_v = (n_i + 1)*(n_j + 1)
        n_r = n_i + n_j + 1
        n_q = n_i*n_j
        // Knoopnummers: eerst de bodem, dan per hoogte de lange wand (van midden naar hoek) en de korte wand (van hoek naar midden).
        kn_b(i; j) = j*(n_i + 1) + i + 1
        kn_w(m; k) = if(k ≡ 0; if(m ≤ n_i; m + 1; kn_b(n_i; m - n_i)); n_v + (k - 1)*n_r + m + 1)
        // Het net is fijn bij de voet en de hoeken, waar de momenten het snelst veranderen, en grover naar het midden.
        x_k(i) = L_k*(1 - (1 - i/n_i)^1.7)
        y_k(j) = B_k*(j/n_j)^1.7
        z_k(k) = H_k*(k/n_k)^1.7
        // Gemiddelde waterdruk op een strook van de wand tussen twee hoogten boven de onderkant van de bak.
        d_ln = d_l/(1 m)
        nat(z) = max(d_ln - z; 0)
        p_wn = p_w/(1 kN/m^2)
        q_str(k) = p_wn/d_ln*(nat(z_v + z_k(k - 1))^2 - nat(z_v + z_k(k))^2)/(2*(z_k(k) - z_k(k - 1)))
        γ_bn = γ_b/(1 kN/m^3)
        q_b = p_vd/(1 kN/m^2) - γ_Gd*γ_bn*t_v/(1 m)
        g_wn = γ_Gd*γ_bn*t_w/(1 m)
        #show
        @kern bak = solve_open_fem_3d
          analysis = "linear"
          bucklingModes = 0
          schemaVersion = 2
          materials[1].id = 1
          materials[1].name = "beton"
          materials[1].eMpa = round(E_cm/(1 MPa))
          materials[1].nu = 0.2
          // de knopen
          #for j = 0 : n_j
          #for i = 0 : n_i
          nodes[kn_b(i; j)].id = kn_b(i; j)
          nodes[kn_b(i; j)].x = x_k(i)
          nodes[kn_b(i; j)].y = y_k(j)
          nodes[kn_b(i; j)].z = 0
          #loop
          #loop
          #for k = 1 : n_k
          #for m = 0 : n_i + n_j
          nodes[kn_w(m; k)].id = kn_w(m; k)
          nodes[kn_w(m; k)].x = x_k(min(m; n_i))
          nodes[kn_w(m; k)].y = y_k(max(m - n_i; 0))
          nodes[kn_w(m; k)].z = z_k(k)
          #loop
          #loop
          // plaat 1 is de bodem, dan per strook in de hoogte de lange wand en daarna de korte
          plates[1].id = 1
          plates[1].materialId = 1
          plates[1].thicknessM = t_v/(1 m)
          surfaceLoads[1].id = 1
          surfaceLoads[1].plateId = 1
          surfaceLoads[1].qxKnPerM2 = 0
          surfaceLoads[1].qyKnPerM2 = 0
          surfaceLoads[1].qzKnPerM2 = q_b
          #for w = 0 : 1
          #for k = 1 : n_k
          plates[1 + w*n_k + k].id = 1 + w*n_k + k
          plates[1 + w*n_k + k].materialId = 1
          plates[1 + w*n_k + k].thicknessM = t_w/(1 m)
          surfaceLoads[1 + w*n_k + k].id = 1 + w*n_k + k
          surfaceLoads[1 + w*n_k + k].plateId = 1 + w*n_k + k
          surfaceLoads[1 + w*n_k + k].qxKnPerM2 = -w*q_str(k)
          surfaceLoads[1 + w*n_k + k].qyKnPerM2 = (1 - w)*q_str(k)
          surfaceLoads[1 + w*n_k + k].qzKnPerM2 = -g_wn
          #loop
          #loop
          #for j = 1 : n_j
          #for i = 1 : n_i
          shellElements[(j - 1)*n_i + i].id = (j - 1)*n_i + i
          shellElements[(j - 1)*n_i + i].plateId = 1
          shellElements[(j - 1)*n_i + i].nodeIds = [kn_b(i - 1; j - 1); kn_b(i; j - 1); kn_b(i; j); kn_b(i - 1; j)]
          #loop
          #loop
          #for k = 1 : n_k
          #for m = 1 : n_i + n_j
          shellElements[n_q + (k - 1)*(n_i + n_j) + m].id = n_q + (k - 1)*(n_i + n_j) + m
          shellElements[n_q + (k - 1)*(n_i + n_j) + m].plateId = 1 + k + if(m > n_i; n_k; 0)
          shellElements[n_q + (k - 1)*(n_i + n_j) + m].nodeIds = [kn_w(m - 1; k - 1); kn_w(m; k - 1); kn_w(m; k); kn_w(m - 1; k)]
          #loop
          #loop
          // symmetrie in het midden van de bodem en de wanden
          #for j = 0 : n_j
          supports[j + 1].nodeId = kn_b(0; j)
          supports[j + 1].ux = true
          supports[j + 1].uy = j ≡ n_j
          supports[j + 1].uz = false
          supports[j + 1].rx = j ≡ n_j
          supports[j + 1].ry = true
          supports[j + 1].rz = true
          #loop
          #for i = 1 : n_i
          supports[n_j + 1 + i].nodeId = kn_b(i; n_j)
          supports[n_j + 1 + i].ux = false
          supports[n_j + 1 + i].uy = true
          supports[n_j + 1 + i].uz = false
          supports[n_j + 1 + i].rx = true
          supports[n_j + 1 + i].ry = false
          supports[n_j + 1 + i].rz = true
          #loop
          #for k = 1 : n_k - 1
          #for w = 0 : 1
          supports[n_r + 2*(k - 1) + w + 1].nodeId = kn_w(w*(n_i + n_j); k)
          supports[n_r + 2*(k - 1) + w + 1].ux = w ≡ 0
          supports[n_r + 2*(k - 1) + w + 1].uy = w ≡ 1
          supports[n_r + 2*(k - 1) + w + 1].uz = false
          supports[n_r + 2*(k - 1) + w + 1].rx = w ≡ 1
          supports[n_r + 2*(k - 1) + w + 1].ry = w ≡ 0
          supports[n_r + 2*(k - 1) + w + 1].rz = true
          #loop
          #loop
          // de bovenrand: verticaal vast onder de woning, en eventueel ook horizontaal
          #for m = 0 : n_i + n_j
          supports[n_r + 2*(n_k - 1) + m + 1].nodeId = kn_w(m; n_k)
          supports[n_r + 2*(n_k - 1) + m + 1].ux = if(m ≡ 0; true; if(m ≥ n_i; wandkop ≡ 1; false))
          supports[n_r + 2*(n_k - 1) + m + 1].uy = if(m ≡ n_i + n_j; true; if(m ≤ n_i; wandkop ≡ 1; false))
          supports[n_r + 2*(n_k - 1) + m + 1].uz = true
          supports[n_r + 2*(n_k - 1) + m + 1].rx = m ≡ n_i + n_j
          supports[n_r + 2*(n_k - 1) + m + 1].ry = m ≡ 0
          supports[n_r + 2*(n_k - 1) + m + 1].rz = if(m ≡ 0; true; m ≡ n_i + n_j)
          #loop
        @end

        #hide
        ger_b = bool(max(bak.shellNodes.plateId) ≡ 1 + 2*n_k)
        #show
        #if ger_b ≡ 1
            #hide
            // De uitkomsten staan per plaat: eerst de bodem, dan de stroken van de lange en van de korte wand, elk met twee rijen knopen.
            n_lw = 2*n_k*(n_i + 1)
            n_kw = 2*n_k*(n_j + 1)
            b_pl = bak.shellNodes.plateId
            b_mx = bak.shellNodes.mxxKnmPerM
            b_my = bak.shellNodes.myyKnmPerM
            b_mxy = bak.shellNodes.mxyKnmPerM
            b_nx = bak.shellNodes.nxxKnPerM
            b_ny = bak.shellNodes.nyyKnPerM
            b_nxy = bak.shellNodes.nxyKnPerM
            is_l = dotMultiply(larger(b_pl; 1); smaller(b_pl; n_k + 2))
            is_k = larger(b_pl; n_k + 1)*1
            #show
            m_v,l = min(dotMultiply(b_my; is_l))*kN', lange wand: staand moment per meter onderaan; negatief is trek aan de waterkant'
            m_h,l = min(dotMultiply(b_mx; is_l))*kN', lange wand: liggend moment per meter bij de hoek'
            m_v,k = min(dotMultiply(b_my; is_k))*kN', korte wand: staand moment per meter onderaan'
            m_h,k = min(dotMultiply(b_mx; is_k))*kN', korte wand: liggend moment per meter bij de hoek'

            ## 8.2 De wapening

            '<i>In elk punt van de wanden en de bodem bepaalt het drielagenmodel de benodigde wapening uit de momenten. Trek in het vlak van de plaat telt mee; druk niet, dat is aan de veilige kant.</i>

            @kern w_l = solve_native_fem
              inputs.kind = "threeLayerBatch"
              inputs.input.configuration.thicknessMm = t_w
              inputs.input.configuration.topSkinMm = 2*a_ww
              inputs.input.configuration.bottomSkinMm = 2*a_ww
              inputs.input.configuration.topReinforcement.asX = a_sh
              inputs.input.configuration.topReinforcement.asY = a_sv
              inputs.input.configuration.bottomReinforcement.asX = a_sh
              inputs.input.configuration.bottomReinforcement.asY = a_sv
              inputs.input.configuration.fcdMpa = f_cd
              inputs.input.configuration.fydMpa = f_yd
              inputs.input.configuration.nuPrime = ν_1
              inputs.input.configuration.compressionModel = "ec2AnnexF"
              #for k = 1 : n_lw
              inputs.input.samples[k].id = string(k)
              inputs.input.samples[k].positionM = [0; k]
              inputs.input.samples[k].forces.nx = round(max(take(n_v + k; b_nx); 0); 3)
              inputs.input.samples[k].forces.ny = round(max(take(n_v + k; b_ny); 0); 3)
              inputs.input.samples[k].forces.nxy = round(take(n_v + k; b_nxy); 3)
              inputs.input.samples[k].forces.mx = round(take(n_v + k; b_mx); 3)
              inputs.input.samples[k].forces.my = round(take(n_v + k; b_my); 3)
              inputs.input.samples[k].forces.mxy = round(take(n_v + k; b_mxy); 3)
              inputs.input.samples[k].forces.vx = 0
              inputs.input.samples[k].forces.vy = 0
              #loop
            @end
            @kern w_k = solve_native_fem
              inputs.kind = "threeLayerBatch"
              inputs.input.configuration.thicknessMm = t_w
              inputs.input.configuration.topSkinMm = 2*a_ww
              inputs.input.configuration.bottomSkinMm = 2*a_ww
              inputs.input.configuration.topReinforcement.asX = a_sh
              inputs.input.configuration.topReinforcement.asY = a_sv
              inputs.input.configuration.bottomReinforcement.asX = a_sh
              inputs.input.configuration.bottomReinforcement.asY = a_sv
              inputs.input.configuration.fcdMpa = f_cd
              inputs.input.configuration.fydMpa = f_yd
              inputs.input.configuration.nuPrime = ν_1
              inputs.input.configuration.compressionModel = "ec2AnnexF"
              #for k = 1 : n_kw
              inputs.input.samples[k].id = string(k)
              inputs.input.samples[k].positionM = [0; k]
              inputs.input.samples[k].forces.nx = round(max(take(n_v + n_lw + k; b_nx); 0); 3)
              inputs.input.samples[k].forces.ny = round(max(take(n_v + n_lw + k; b_ny); 0); 3)
              inputs.input.samples[k].forces.nxy = round(take(n_v + n_lw + k; b_nxy); 3)
              inputs.input.samples[k].forces.mx = round(take(n_v + n_lw + k; b_mx); 3)
              inputs.input.samples[k].forces.my = round(take(n_v + n_lw + k; b_my); 3)
              inputs.input.samples[k].forces.mxy = round(take(n_v + n_lw + k; b_mxy); 3)
              inputs.input.samples[k].forces.vx = 0
              inputs.input.samples[k].forces.vy = 0
              #loop
            @end
            @kern w_b = solve_native_fem
              inputs.kind = "threeLayerBatch"
              inputs.input.configuration.thicknessMm = t_v
              inputs.input.configuration.topSkinMm = 2*a_w
              inputs.input.configuration.bottomSkinMm = 2*a_w
              inputs.input.configuration.topReinforcement.asX = a_sx
              inputs.input.configuration.topReinforcement.asY = a_sy
              inputs.input.configuration.bottomReinforcement.asX = a_sx
              inputs.input.configuration.bottomReinforcement.asY = a_sy
              inputs.input.configuration.fcdMpa = f_cd
              inputs.input.configuration.fydMpa = f_yd
              inputs.input.configuration.nuPrime = ν_1
              inputs.input.configuration.compressionModel = "ec2AnnexF"
              #for k = 1 : n_v
              inputs.input.samples[k].id = string(k)
              inputs.input.samples[k].positionM = [0; k]
              inputs.input.samples[k].forces.nx = round(max(take(k; b_nx); 0); 3)
              inputs.input.samples[k].forces.ny = round(max(take(k; b_ny); 0); 3)
              inputs.input.samples[k].forces.nxy = round(take(k; b_nxy); 3)
              inputs.input.samples[k].forces.mx = round(take(k; b_mx); 3)
              inputs.input.samples[k].forces.my = round(take(k; b_my); 3)
              inputs.input.samples[k].forces.mxy = round(take(k; b_mxy); 3)
              inputs.input.samples[k].forces.vx = 0
              inputs.input.samples[k].forces.vy = 0
              #loop
            @end
            #hide
            ger_ww = bool(w_l.result.checkedPoints > 0)*bool(w_k.result.checkedPoints > 0)*bool(w_b.result.checkedPoints > 0)
            #show
            #if ger_ww ≡ 1
                #hide
                A_luh = max(w_l.result.results.result.top.requiredAsXmm2PerM)
                A_luv = max(w_l.result.results.result.top.requiredAsYmm2PerM)
                A_lih = max(w_l.result.results.result.bottom.requiredAsXmm2PerM)
                A_liv = max(w_l.result.results.result.bottom.requiredAsYmm2PerM)
                A_kuh = max(w_k.result.results.result.top.requiredAsXmm2PerM)
                A_kuv = max(w_k.result.results.result.top.requiredAsYmm2PerM)
                A_kih = max(w_k.result.results.result.bottom.requiredAsXmm2PerM)
                A_kiv = max(w_k.result.results.result.bottom.requiredAsYmm2PerM)
                A_buh = max(w_b.result.results.result.bottom.requiredAsXmm2PerM)
                A_buv = max(w_b.result.results.result.bottom.requiredAsYmm2PerM)
                A_bih = max(w_b.result.results.result.top.requiredAsXmm2PerM)
                A_biv = max(w_b.result.results.result.top.requiredAsYmm2PerM)
                #show
                '<table style="border-collapse:collapse; font-size:0.9em;">
                '<tr style="border-bottom:1.5px solid #6b7280;"><th style="padding:1px 10px; text-align:left;">Laag</th><th style="padding:1px 10px; text-align:right;">nodig liggend (x)</th><th style="padding:1px 10px; text-align:right;">aanwezig</th><th style="padding:1px 10px; text-align:right;">nodig staand (y)</th><th style="padding:1px 10px; text-align:right;">aanwezig</th></tr>
                '<tr><td style="padding:0 10px;">lange wand, waterkant</td><td style="padding:0 10px; text-align:right;">'round(A_luh)'</td><td style="padding:0 10px; text-align:right;">'round(a_sh)'</td><td style="padding:0 10px; text-align:right;">'round(A_luv)'</td><td style="padding:0 10px; text-align:right;">'round(a_sv)'</td></tr>
                '<tr><td style="padding:0 10px;">lange wand, binnenkant</td><td style="padding:0 10px; text-align:right;">'round(A_lih)'</td><td style="padding:0 10px; text-align:right;">'round(a_sh)'</td><td style="padding:0 10px; text-align:right;">'round(A_liv)'</td><td style="padding:0 10px; text-align:right;">'round(a_sv)'</td></tr>
                '<tr><td style="padding:0 10px;">korte wand, waterkant</td><td style="padding:0 10px; text-align:right;">'round(A_kuh)'</td><td style="padding:0 10px; text-align:right;">'round(a_sh)'</td><td style="padding:0 10px; text-align:right;">'round(A_kuv)'</td><td style="padding:0 10px; text-align:right;">'round(a_sv)'</td></tr>
                '<tr><td style="padding:0 10px;">korte wand, binnenkant</td><td style="padding:0 10px; text-align:right;">'round(A_kih)'</td><td style="padding:0 10px; text-align:right;">'round(a_sh)'</td><td style="padding:0 10px; text-align:right;">'round(A_kiv)'</td><td style="padding:0 10px; text-align:right;">'round(a_sv)'</td></tr>
                '<tr><td style="padding:0 10px;">bodem, waterkant</td><td style="padding:0 10px; text-align:right;">'round(A_buh)'</td><td style="padding:0 10px; text-align:right;">'round(a_sx)'</td><td style="padding:0 10px; text-align:right;">'round(A_buv)'</td><td style="padding:0 10px; text-align:right;">'round(a_sy)'</td></tr>
                '<tr><td style="padding:0 10px;">bodem, binnenkant</td><td style="padding:0 10px; text-align:right;">'round(A_bih)'</td><td style="padding:0 10px; text-align:right;">'round(a_sx)'</td><td style="padding:0 10px; text-align:right;">'round(A_biv)'</td><td style="padding:0 10px; text-align:right;">'round(a_sy)'</td></tr>
                '</table>
                '<i>In mm² per meter, het grootste van alle punten van dat deel. De bodem staat hier nog eens, nu vast aan de wanden: langs de rand zit de trek dan aan de waterkant. In het midden is de vrij opgelegde bodem van hoofdstuk 7 maatgevend.</i>
                UC_wand = max(A_luh/a_sh; A_luv/a_sv; A_lih/a_sh; A_liv/a_sv; A_kuh/a_sh; A_kuv/a_sv; A_kih/a_sh; A_kiv/a_sv)', benutting van de wapening van de wanden'
                UC_rand = max(A_buh/a_sx; A_buv/a_sy; A_bih/a_sx; A_biv/a_sy)', benutting van de wapening van de bodem, vast aan de wanden'

                ## 8.3 Dwarskracht in de wand

                '<i>Zonder beugels moet het beton de dwarskracht alleen dragen (NEN-EN 1992-1-1, 6.2.2). Veilig gerekend: alle waterdruk op een strook van een meter gaat naar de bodem, niets naar de hoeken.</i>

                V_Ed = p_w*d_l/2 to kN/m', dwarskracht onderaan de wand'
                #hide
                d_w = t_w - c_nom - ø_h - ø_v/2
                k_w = min(1 + sqrt(200 mm/d_w); 2)
                ρ_l = min(a_sv/(1000*d_w/(1 mm)); 0.02)
                f_n = f_ck/(1 N/mm^2)
                #show
                d_w', nuttige hoogte van de staande staven'
                v_Rdc = max(0.12*k_w*(100*ρ_l*f_n)^(1/3); 0.035*k_w^1.5*sqrt(f_n))*N/mm^2', schuifspanning die het beton opneemt'
                V_Rdc = v_Rdc*d_w to kN/m', weerstand'
                UC_V = V_Ed/V_Rdc', benutting van de dwarskracht'
                '<i>Niet getoetst in dit blad: de scheurwijdte en de waterdichtheid, de verankering van de staven in de hoeken, sparingen, en stoten door boten of ijs.</i>
            #else
                '<b style="color:#b91c1c">Nog niet gerekend.</b> De wapening van de wanden volgt uit het drielagenmodel van Open FEM Studio en staat hier zodra het antwoord er is.
            #end if
        #else
            '<b style="color:#b91c1c">Nog niet gerekend.</b> De momenten in de wanden rekent Open FEM Studio. Dat gebeurt in de desktop-app van Open CalcSheet Studio; in de browser staat hier geen uitkomst.
        #end if
        #end if

        #if transport ≡ 1

        # 9. Transport met de duwboot

        '<i>Een duwboot brengt de bak over het water naar zijn plek. Het blad rekent twee situaties: de lege bak, en de bak met de woning erop, zonder inrichting en bewoners. Alleen een bodem zonder wanden drijft niet: beton is zwaarder dan water. Voor het water maakt het niet uit of de bak vaart of het water stroomt; de twee snelheden tellen op.</i>

        ## 9.1 De kracht van het water

        v = v_t + v_s to m/s', snelheid van het water langs de bak'
        p_st = 1/2*ρ_w*v^2 to kN/m^2', stuwdruk'
        k_wa = 1.44', vormfactor voor een rechthoek (NEN-EN 1991-1-6, 4.9)'
        p_v = k_wa*p_st to kN/m^2', druk van de stroming op de voorwand'
        h_st = v^2/(2*9.81 m/s^2) to m', hoogte waarmee het water voor de bak opstuwt'

        '<b>Leeg</b>
        W_l = G_bak', gewicht: alleen de bak'
        T_l = W_l/(γ_w*L*B) to m', diepgang'
        F_l = p_v*B*T_l to kN', weerstand van het water: ½ · k · ρ · T · B · v² (NEN-EN 1991-1-6, 4.1)'

        '<b>Met woning</b>
        W_m = G_bak + G_op', gewicht: de bak en de woning'
        T_m = W_m/(γ_w*L*B) to m', diepgang'
        F_m = p_v*B*T_m to kN', weerstand van het water'

        #hide
        // Langsscheepse stabiliteit: de duwkracht grijpt hoger aan dan de weerstand, dus de boeg duikt.
        KG_l = z_bak
        KG_m = (G_bak*z_bak + G_op*z_op)/W_m to m
        GM_l = T_l/2 + B^2/(12*T_l) - KG_l to m
        GM_m = T_m/2 + B^2/(12*T_m) - KG_m to m
        GL_l = T_l/2 + L^2/(12*T_l) - KG_l to m
        GL_m = T_m/2 + L^2/(12*T_m) - KG_m to m
        d_bl = L/2*F_l*(z_d - T_l/2)/(W_l*GL_l) to m
        d_bm = L/2*F_m*(z_d - T_m/2)/(W_m*GL_m) to m
        f_bl = H - T_l - d_bl - h_st to m
        f_bm = H - T_m - d_bm - h_st to m
        v_max = sqrt(2*9.81*max(min(H - T_l - d_bl; H - T_m - d_bm)/(1 m); 0))*3.6
        nl2(x) = round(x; 2)
        #show
        '<table style="border-collapse:collapse; font-size:0.9em;">
        '<tr style="border-bottom:1.5px solid #6b7280;"><th style="padding:1px 10px; text-align:left;">Bij 'round(v/(1 km/h); 1)' km/u</th><th style="padding:1px 10px; text-align:right;">leeg</th><th style="padding:1px 10px; text-align:right;">met woning</th></tr>
        '<tr><td style="padding:0 10px;">diepgang [m]</td><td style="padding:0 10px; text-align:right;">'nl2(T_l/(1 m))'</td><td style="padding:0 10px; text-align:right;">'nl2(T_m/(1 m))'</td></tr>
        '<tr><td style="padding:0 10px;">weerstand, dus de duwkracht bij vaste snelheid [kN]</td><td style="padding:0 10px; text-align:right;">'round(F_l/(1 kN); 1)'</td><td style="padding:0 10px; text-align:right;">'round(F_m/(1 kN); 1)'</td></tr>
        '<tr><td style="padding:0 10px;">duwkracht met toeslag [kN]</td><td style="padding:0 10px; text-align:right;">'round(k_d*F_l/(1 kN); 1)'</td><td style="padding:0 10px; text-align:right;">'round(k_d*F_m/(1 kN); 1)'</td></tr>
        '<tr><td style="padding:0 10px;">vermogen om de bak te duwen, F · v [kW]</td><td style="padding:0 10px; text-align:right;">'round(F_l/(1 kN)*v/(1 m/s))'</td><td style="padding:0 10px; text-align:right;">'round(F_m/(1 kN)*v/(1 m/s))'</td></tr>
        '<tr><td style="padding:0 10px;">boeg duikt door de duwkracht [m]</td><td style="padding:0 10px; text-align:right;">'nl2(d_bl/(1 m))'</td><td style="padding:0 10px; text-align:right;">'nl2(d_bm/(1 m))'</td></tr>
        '<tr><td style="padding:0 10px;">vrijboord aan de boeg, boven het opgestuwde water [m]</td><td style="padding:0 10px; text-align:right;">'nl2(f_bl/(1 m))'</td><td style="padding:0 10px; text-align:right;">'nl2(f_bm/(1 m))'</td></tr>
        '<tr><td style="padding:0 10px;">metacentrische hoogte GM, dwars [m]</td><td style="padding:0 10px; text-align:right;">'nl2(GM_l/(1 m))'</td><td style="padding:0 10px; text-align:right;">'nl2(GM_m/(1 m))'</td></tr>
        '</table>
        '<i>De vormfactor uit de norm is voor stroming langs een vast blok. De wrijving langs de zijkanten en de bodem, wind en ondiep of smal vaarwater staan niet apart in de som. In een smal kanaal is de weerstand hoger.</i>
        #if min(f_bl; f_bm) ≤ 0 m
            '<b style="color:#b91c1c">Het water komt aan de boeg over de rand</b> als er niets boven de bak uitsteekt. Vaar langzamer dan ongeveer 'round(v_max; 1)' km/u, of zet een schot op de boeg.
        #end if
        #if min(GM_l; GM_m) ≤ 0 m
            '<b style="color:#b91c1c">GM is niet positief: de bak kantelt tijdens het transport.</b>
        #end if

        #hide
        n_L = L/(1 m)
        n_H = H/(1 m)
        n_D = z_d/(1 m)
        n_S = h_st/(1 m)
        s_t = min(250/n_L; 60/n_H)
        x_a = 190
        x_b = x_a + n_L*s_t
        y_w = 110
        #show
        #for i = 1 : 2
        #hide
        d_t = if(i ≡ 1; T_l; T_m)/(1 m)
        F_t = if(i ≡ 1; F_l; F_m)/(1 kN)
        y_o = y_w + d_t*s_t
        y_r = y_o - n_H*s_t
        y_d = y_o - n_D*s_t
        y_f = y_w + d_t*s_t/2
        #show
        '<svg viewBox="0 0 580 185" xmlns="http://www.w3.org/2000/svg" style="width:100%; max-width:660px; font-family:sans-serif; font-size:11px;">
        '  <rect x="0" y="'y_w'" width="580" height="'185 - y_w'" style="fill:#bae6fd"/>
        '  <path d="M'x_b' 'y_w'V'y_w - min(n_S; n_H - d_t)*s_t'Q'x_b + 14' 'y_w - 2' 'x_b + 44' 'y_w'Z" style="fill:#bae6fd; stroke:#0284c7; stroke-width:1.2"/>
        '  <line x1="0" y1="'y_w'" x2="'x_a'" y2="'y_w'" style="stroke:#0284c7; stroke-width:1.2"/>
        '  <line x1="'x_b + 44'" y1="'y_w'" x2="580" y2="'y_w'" style="stroke:#0284c7; stroke-width:1.2"/>
        '  <path d="M24 'y_w - 12'H'x_a - 12'V'y_w + 16'Q'x_a - 14' 'y_w + 24' 'x_a - 28' 'y_w + 24'H44Q28 'y_w + 22' 24 'y_w - 12'Z" style="fill:#475569; stroke:#1e293b; stroke-width:1"/>
        '  <path d="M62 'y_w - 12'v-22h62v22z" style="fill:#f8fafc; stroke:#1e293b; stroke-width:1"/>
        '  <path d="M78 'y_w - 34'v-22h34v22z" style="fill:#f8fafc; stroke:#1e293b; stroke-width:1"/>
        '  <path d="M84 'y_w - 51'h22v9h-22z" style="fill:#7dd3fc; stroke:#1e293b; stroke-width:0.6"/>
        '  <path d="M'x_a - 24' 'max(y_w - 12; y_d + h_d/(2 m)*s_t)'V'y_d - h_d/(2 m)*s_t'H'x_a - 12'V'y_w - 12'Z" style="fill:#475569; stroke:#1e293b; stroke-width:1"/>
        '  <rect x="'x_a - 12'" y="'y_d - h_d/(2 m)*s_t'" width="12" height="'h_d/(1 m)*s_t'" style="fill:#1e293b"/>
        '  <text x="93" y="'y_w + 8'" text-anchor="middle" style="fill:#ffffff">duwboot</text>
        '  <rect x="'x_a'" y="'y_r'" width="'n_L*s_t'" height="'n_H*s_t'" style="fill:#d6d3d1; stroke:#57534e; stroke-width:1"/>
        '  <rect x="'x_a + max(t_w/(1 m)*s_t; 2)'" y="'y_r'" width="'n_L*s_t - 2*max(t_w/(1 m)*s_t; 2)'" height="'n_H*s_t - max(t_v/(1 m)*s_t; 2)'" style="fill:#f5f5f4; stroke:#a8a29e; stroke-width:0.6"/>
        #if i ≡ 2
        '  <path d="M'x_a + 0.06*n_L*s_t' 'y_r'v-34h'0.88*n_L*s_t'v34z" style="fill:#fef3c7; stroke:#92400e; stroke-width:1"/>
        '  <text x="'(x_a + x_b)/2'" y="'y_r - 13'" text-anchor="middle" style="fill:#92400e">woning</text>
        #end if
        '  <path d="M'x_a + 4' 'y_d'h44m-8 -5 8 5 -8 5" style="stroke:#047857; stroke-width:2.4; fill:none"/>
        '  <text x="'x_a + 54'" y="'y_d + 4'" style="fill:#047857">duwkracht</text>
        '  <path d="M'x_b + 52' 'y_f'H'x_b + 4'm8 -5 -8 5 8 5" style="stroke:#b91c1c; stroke-width:2.4; fill:none"/>
        '  <text x="'x_b + 57'" y="'y_f + 4'" style="fill:#b91c1c">F = 'round(F_t)' kN</text>
        '  <path d="M570 'y_o + 9'h-60m7 -4 -7 4 7 4M500 'y_o + 9'h-60m7 -4 -7 4 7 4" style="stroke:#0369a1; stroke-width:1.2; fill:none"/>
        '  <text x="570" y="'y_o + 23'" text-anchor="end" style="fill:#0369a1">water langs de bak 'round(v/(1 km/h); 1)' km/u</text>
        '  <path d="M'x_a + 110' 'y_w'V'y_o'm-4 0h8M'x_a + 106' 'y_w'h8" style="stroke:#b45309; stroke-width:1; fill:none"/>
        '  <text x="'x_a + 118'" y="'y_f + 4'" style="fill:#b45309">T = 'nl2(d_t)' m</text>
        #if i ≡ 1
        '  <text x="8" y="16" style="fill:#1e293b; font-weight:bold; font-size:12px;">Leeg tijdens transport</text>
        #else
        '  <text x="8" y="16" style="fill:#1e293b; font-weight:bold; font-size:12px;">Met de woning erop</text>
        #end if
        '</svg>
        #loop
        '<i>De duwboot staat tegen de achterwand en duwt op twee blokken. Het water drukt terug op de voorwand en stuwt daar op. De boot is niet op schaal.</i>

        ## 9.2 De wapening tijdens het transport

        #hide
        blok_ok = bool(b_d > 0 m)*bool(h_d > 0 m)*bool(a_d ≥ b_d)*bool(a_d + b_d ≤ B - 2*t_w)*bool(z_d - h_d/2 ≥ t_v)*bool(z_d + h_d/2 ≤ H)
        #show
        #if blok_ok ≡ 0
            '<b style="color:#b91c1c">De duwblokken vallen buiten de achterwand of over elkaar.</b> Pas de hoogte, de afstand of de maat van de blokken aan.
        #else if 4*a_ww ≥ t_w
            '<b style="color:#b91c1c">De wapeningsnetten passen niet in de wand; zie hoofdstuk 8.</b>
        #else if 4*a_w ≥ t_v
            '<b style="color:#b91c1c">De wapeningsnetten passen niet in de bodem; zie hoofdstuk 7.</b>
        #else

        '<i>Open FEM Studio rekent voor beide situaties de hele bak, drijvend op het water. Op alle wanden staat de waterdruk van die diepgang. Op de voorwand komt de druk van de stroming erbij, ook op het opgestuwde water. Op de achterwand drukken de twee duwblokken. De bovenrand is vrij: de stijfheid van de woning telt niet mee.</i>

        F_dl = γ_Q*k_d*F_l to kN', rekenwaarde van de duwkracht, leeg'
        F_dm = γ_Q*k_d*F_m to kN', rekenwaarde van de duwkracht, met woning'

        #hide
        // De halve bak in de breedte, over de hele lengte, twee keer naast elkaar: s = 0 leeg, s = 1 met woning.
        // x van de achterwand (0) naar de voorwand, y van de zijwand (0) naar het midden, z omhoog; in m, op de harten.
        u_i = 20
        u_j = 10
        u_k = 8
        u_m = u_i + 2*u_j
        N_b = (u_i + 1)*(u_j + 1)
        N_s = N_b + u_k*(u_m + 1)
        E_s = u_i*u_j + u_k*u_m
        P_s = 1 + 3*u_k
        L_c = (L - t_w)/(1 m)
        B_c = (B - t_w)/(2 m)
        z_h0 = t_v/(2 m)
        H_c = H/(1 m) - z_h0
        x_t(i) = if(i ≤ u_i/2; L_c/2*(2*i/u_i)^1.4; L_c - L_c/2*(2*(u_i - i)/u_i)^1.4)
        y_t(j) = B_c*(j/u_j)^1.2
        z_t(k) = H_c*k/u_k
        // De rand rond: van het midden van de achterwand langs de zijwand naar het midden van de voorwand.
        i_m(m) = min(max(m - u_j; 0); u_i)
        j_m(m) = if(m < u_j; u_j - m; max(m - u_j - u_i; 0))
        k_b(s; i; j) = s*N_s + j*(u_i + 1) + i + 1
        k_r(s; m; k) = if(k ≡ 0; k_b(s; i_m(m); j_m(m)); s*N_s + N_b + (k - 1)*(u_m + 1) + m + 1)
        w_m(m) = if(m ≤ u_j; 0; if(m ≤ u_j + u_i; 1; 2))
        // Waterdruk per strook, gemiddeld tussen twee hoogten: staand water, en het deel van de stroming daarbovenop.
        g_n = γ_w/(1 kN/m^3)
        p_n = p_v/(1 kN/m^2)
        // Getallen zonder eenheid: in een lus met m als teller is m geen meter meer.
        T_ln = T_l/(1 m)
        T_mn = T_m/(1 m)
        b_n = b_d/(1 m)
        h_n = h_d/(1 m)
        T_t(s) = if(s ≡ 0; T_ln; T_mn)
        F_n(s) = if(s ≡ 0; F_dl; F_dm)/(1 kN)
        dr(u) = max(u; 0)^2/2
        q_w(s; k) = g_n*(dr(T_t(s) - z_h0 - z_t(k - 1)) - dr(T_t(s) - z_h0 - z_t(k)))/(H_c/u_k)
        q_v(s; k) = g_n*(dr(T_t(s) + p_n/g_n - z_h0 - z_t(k - 1)) - dr(T_t(s) + p_n/g_n - z_h0 - z_t(k)))/(H_c/u_k) - q_w(s; k)
        // De opwaartse druk draagt precies het gewicht van wanden en woning; de vloer draagt zichzelf in het water.
        g_t = γ_Gd*γ_b/(1 kN/m^3)*t_w/(1 m)
        o_t = 2*(L_c + 2*B_c)
        G_n(s) = s*γ_Gd*G_op/(1 kN)
        q_o(s) = (g_t*o_t*H_c + G_n(s))/(2*L_c*B_c)
        // Het gewicht van de woning over de bovenrand, per knoop.
        r_m(m) = if(m ≤ u_j; B_c - y_t(j_m(m)); if(m ≤ u_j + u_i; B_c + x_t(i_m(m)); B_c + L_c + y_t(j_m(m))))
        l_m(m) = (r_m(min(m + 1; u_m)) - r_m(max(m - 1; 0)))/2
        // Het duwblok over de knopen: het deel van het blok dat in het vlak van de knoop valt.
        ov(a; b; c; d) = max(min(b; d) - max(a; c); 0)
        y_d1 = B_c - a_d/(2 m) - b_d/(2 m)
        z_d1 = (z_d - h_d/2)/(1 m) - z_h0
        o_y(j) = ov((y_t(max(j - 1; 0)) + y_t(j))/2; (y_t(j) + y_t(min(j + 1; u_j)))/2; y_d1; y_d1 + b_n)/b_n
        o_z(k) = ov((z_t(max(k - 1; 0)) + z_t(k))/2; (z_t(k) + z_t(min(k + 1; u_k)))/2; z_d1; z_d1 + h_n)/h_n
        #show
        @kern tr = solve_open_fem_3d
          analysis = "linear"
          bucklingModes = 0
          schemaVersion = 2
          materials[1].id = 1
          materials[1].name = "beton"
          materials[1].eMpa = round(E_cm/(1 MPa))
          materials[1].nu = 0.2
          #for s = 0 : 1
          #for j = 0 : u_j
          #for i = 0 : u_i
          nodes[k_b(s; i; j)].id = k_b(s; i; j)
          nodes[k_b(s; i; j)].x = x_t(i)
          nodes[k_b(s; i; j)].y = y_t(j) + 3*s*B_c
          nodes[k_b(s; i; j)].z = 0
          // drijvend: verticaal de veer van het water, in de lengte overal een gelijke kleine veer, en symmetrie in het midden
          supports[s*(N_b + 2*u_k) + j*(u_i + 1) + i + 1].nodeId = k_b(s; i; j)
          supports[s*(N_b + 2*u_k) + j*(u_i + 1) + i + 1].ux = false
          supports[s*(N_b + 2*u_k) + j*(u_i + 1) + i + 1].uy = j ≡ u_j
          supports[s*(N_b + 2*u_k) + j*(u_i + 1) + i + 1].uz = false
          supports[s*(N_b + 2*u_k) + j*(u_i + 1) + i + 1].rx = j ≡ u_j
          supports[s*(N_b + 2*u_k) + j*(u_i + 1) + i + 1].ry = false
          supports[s*(N_b + 2*u_k) + j*(u_i + 1) + i + 1].rz = j ≡ u_j
          supports[s*(N_b + 2*u_k) + j*(u_i + 1) + i + 1].kxKnPerM = 1000 kN/m
          #loop
          #loop
          #for k = 1 : u_k
          #for m = 0 : u_m
          nodes[k_r(s; m; k)].id = k_r(s; m; k)
          nodes[k_r(s; m; k)].x = x_t(i_m(m))
          nodes[k_r(s; m; k)].y = y_t(j_m(m)) + 3*s*B_c
          nodes[k_r(s; m; k)].z = z_t(k)
          #loop
          #for w = 0 : 1
          supports[s*(N_b + 2*u_k) + N_b + 2*(k - 1) + w + 1].nodeId = k_r(s; w*u_m; k)
          supports[s*(N_b + 2*u_k) + N_b + 2*(k - 1) + w + 1].ux = false
          supports[s*(N_b + 2*u_k) + N_b + 2*(k - 1) + w + 1].uy = true
          supports[s*(N_b + 2*u_k) + N_b + 2*(k - 1) + w + 1].uz = false
          supports[s*(N_b + 2*u_k) + N_b + 2*(k - 1) + w + 1].rx = true
          supports[s*(N_b + 2*u_k) + N_b + 2*(k - 1) + w + 1].ry = false
          supports[s*(N_b + 2*u_k) + N_b + 2*(k - 1) + w + 1].rz = true
          #loop
          #loop
          // de bodem op het water; daarna per strook de achterwand, de zijwand en de voorwand
          plates[s*P_s + 1].id = s*P_s + 1
          plates[s*P_s + 1].materialId = 1
          plates[s*P_s + 1].thicknessM = t_v/(1 m)
          plates[s*P_s + 1].bedding.kKnPerM3 = g_n
          surfaceLoads[s*P_s + 1].id = s*P_s + 1
          surfaceLoads[s*P_s + 1].plateId = s*P_s + 1
          surfaceLoads[s*P_s + 1].qxKnPerM2 = 0
          surfaceLoads[s*P_s + 1].qyKnPerM2 = 0
          surfaceLoads[s*P_s + 1].qzKnPerM2 = q_o(s)
          #for w = 0 : 2
          #for k = 1 : u_k
          plates[s*P_s + 1 + w*u_k + k].id = s*P_s + 1 + w*u_k + k
          plates[s*P_s + 1 + w*u_k + k].materialId = 1
          plates[s*P_s + 1 + w*u_k + k].thicknessM = t_w/(1 m)
          surfaceLoads[s*P_s + 1 + w*u_k + k].id = s*P_s + 1 + w*u_k + k
          surfaceLoads[s*P_s + 1 + w*u_k + k].plateId = s*P_s + 1 + w*u_k + k
          surfaceLoads[s*P_s + 1 + w*u_k + k].qxKnPerM2 = if(w ≡ 0; γ_Gd*q_w(s; k); if(w ≡ 2; -γ_Gd*q_w(s; k) - γ_Q*q_v(s; k); 0))
          surfaceLoads[s*P_s + 1 + w*u_k + k].qyKnPerM2 = if(w ≡ 1; γ_Gd*q_w(s; k); 0)
          surfaceLoads[s*P_s + 1 + w*u_k + k].qzKnPerM2 = -g_t
          #loop
          #loop
          #for j = 1 : u_j
          #for i = 1 : u_i
          shellElements[s*E_s + (j - 1)*u_i + i].id = s*E_s + (j - 1)*u_i + i
          shellElements[s*E_s + (j - 1)*u_i + i].plateId = s*P_s + 1
          shellElements[s*E_s + (j - 1)*u_i + i].nodeIds = [k_b(s; i - 1; j - 1); k_b(s; i; j - 1); k_b(s; i; j); k_b(s; i - 1; j)]
          #loop
          #loop
          #for k = 1 : u_k
          #for m = 1 : u_m
          shellElements[s*E_s + u_i*u_j + (k - 1)*u_m + m].id = s*E_s + u_i*u_j + (k - 1)*u_m + m
          shellElements[s*E_s + u_i*u_j + (k - 1)*u_m + m].plateId = s*P_s + 1 + w_m(m)*u_k + k
          shellElements[s*E_s + u_i*u_j + (k - 1)*u_m + m].nodeIds = [k_r(s; m - 1; k - 1); k_r(s; m; k - 1); k_r(s; m; k); k_r(s; m - 1; k)]
          #loop
          #loop
          // de woning op de bovenrand, en het duwblok op de achterwand; de kern weigert een last van precies nul
          #for m = 0 : u_m
          nodalLoads[s*(u_m + 1) + m + 1].id = s*(u_m + 1) + m + 1
          nodalLoads[s*(u_m + 1) + m + 1].nodeId = k_r(s; m; u_k)
          nodalLoads[s*(u_m + 1) + m + 1].fx = 0
          nodalLoads[s*(u_m + 1) + m + 1].fy = 0
          nodalLoads[s*(u_m + 1) + m + 1].fz = -G_n(s)/o_t*l_m(m) - 1e-9
          nodalLoads[s*(u_m + 1) + m + 1].mx = 0
          nodalLoads[s*(u_m + 1) + m + 1].my = 0
          nodalLoads[s*(u_m + 1) + m + 1].mz = 0
          #loop
          #for k = 0 : u_k
          #for m = 0 : u_j
          nodalLoads[2*(u_m + 1) + s*(u_k + 1)*(u_j + 1) + k*(u_j + 1) + m + 1].id = 2*(u_m + 1) + s*(u_k + 1)*(u_j + 1) + k*(u_j + 1) + m + 1
          nodalLoads[2*(u_m + 1) + s*(u_k + 1)*(u_j + 1) + k*(u_j + 1) + m + 1].nodeId = k_r(s; m; k)
          nodalLoads[2*(u_m + 1) + s*(u_k + 1)*(u_j + 1) + k*(u_j + 1) + m + 1].fx = F_n(s)/2*o_y(u_j - m)*o_z(k) + 1e-9
          nodalLoads[2*(u_m + 1) + s*(u_k + 1)*(u_j + 1) + k*(u_j + 1) + m + 1].fy = 0
          nodalLoads[2*(u_m + 1) + s*(u_k + 1)*(u_j + 1) + k*(u_j + 1) + m + 1].fz = 0
          nodalLoads[2*(u_m + 1) + s*(u_k + 1)*(u_j + 1) + k*(u_j + 1) + m + 1].mx = 0
          nodalLoads[2*(u_m + 1) + s*(u_k + 1)*(u_j + 1) + k*(u_j + 1) + m + 1].my = 0
          nodalLoads[2*(u_m + 1) + s*(u_k + 1)*(u_j + 1) + k*(u_j + 1) + m + 1].mz = 0
          #loop
          #loop
          #loop
        @end

        #hide
        ger_t = bool(max(tr.shellNodes.plateId) ≡ 2*P_s)
        #show
        #if ger_t ≡ 1
            #hide
            // Per bak eerst de knopen van de bodem, dan die van de drie wanden, elke strook met twee rijen.
            t_pl = tr.shellNodes.plateId
            t_mx = tr.shellNodes.mxxKnmPerM
            t_my = tr.shellNodes.myyKnmPerM
            t_mxy = tr.shellNodes.mxyKnmPerM
            t_nx = tr.shellNodes.nxxKnPerM
            t_ny = tr.shellNodes.nyyKnPerM
            t_nxy = tr.shellNodes.nxyKnPerM
            N_w = 2*u_k*(u_i + 1 + 2*(u_j + 1))
            i_w(n) = n + if(n ≤ N_w; N_b; 2*N_b)
            i_v(n) = n + if(n ≤ N_b; 0; N_w)
            #show
            @kern t_w1 = solve_native_fem
              inputs.kind = "threeLayerBatch"
              inputs.input.configuration.thicknessMm = t_w
              inputs.input.configuration.topSkinMm = 2*a_ww
              inputs.input.configuration.bottomSkinMm = 2*a_ww
              inputs.input.configuration.topReinforcement.asX = a_sh
              inputs.input.configuration.topReinforcement.asY = a_sv
              inputs.input.configuration.bottomReinforcement.asX = a_sh
              inputs.input.configuration.bottomReinforcement.asY = a_sv
              inputs.input.configuration.fcdMpa = f_cd
              inputs.input.configuration.fydMpa = f_yd
              inputs.input.configuration.nuPrime = ν_1
              inputs.input.configuration.compressionModel = "ec2AnnexF"
              #for n = 1 : 2*N_w
              inputs.input.samples[n].id = string(n)
              inputs.input.samples[n].positionM = [0; n]
              inputs.input.samples[n].forces.nx = round(max(take(i_w(n); t_nx); 0); 3)
              inputs.input.samples[n].forces.ny = round(max(take(i_w(n); t_ny); 0); 3)
              inputs.input.samples[n].forces.nxy = round(take(i_w(n); t_nxy); 3)
              inputs.input.samples[n].forces.mx = round(take(i_w(n); t_mx); 3)
              inputs.input.samples[n].forces.my = round(take(i_w(n); t_my); 3)
              inputs.input.samples[n].forces.mxy = round(take(i_w(n); t_mxy); 3)
              inputs.input.samples[n].forces.vx = 0
              inputs.input.samples[n].forces.vy = 0
              #loop
            @end
            @kern t_b1 = solve_native_fem
              inputs.kind = "threeLayerBatch"
              inputs.input.configuration.thicknessMm = t_v
              inputs.input.configuration.topSkinMm = 2*a_w
              inputs.input.configuration.bottomSkinMm = 2*a_w
              inputs.input.configuration.topReinforcement.asX = a_sx
              inputs.input.configuration.topReinforcement.asY = a_sy
              inputs.input.configuration.bottomReinforcement.asX = a_sx
              inputs.input.configuration.bottomReinforcement.asY = a_sy
              inputs.input.configuration.fcdMpa = f_cd
              inputs.input.configuration.fydMpa = f_yd
              inputs.input.configuration.nuPrime = ν_1
              inputs.input.configuration.compressionModel = "ec2AnnexF"
              #for n = 1 : 2*N_b
              inputs.input.samples[n].id = string(n)
              inputs.input.samples[n].positionM = [0; n]
              inputs.input.samples[n].forces.nx = round(max(take(i_v(n); t_nx); 0); 3)
              inputs.input.samples[n].forces.ny = round(max(take(i_v(n); t_ny); 0); 3)
              inputs.input.samples[n].forces.nxy = round(take(i_v(n); t_nxy); 3)
              inputs.input.samples[n].forces.mx = round(take(i_v(n); t_mx); 3)
              inputs.input.samples[n].forces.my = round(take(i_v(n); t_my); 3)
              inputs.input.samples[n].forces.mxy = round(take(i_v(n); t_mxy); 3)
              inputs.input.samples[n].forces.vx = 0
              inputs.input.samples[n].forces.vy = 0
              #loop
            @end
            #hide
            ger_tw = bool(t_w1.result.checkedPoints > 0)*bool(t_b1.result.checkedPoints > 0)
            #show
            #if ger_tw ≡ 1
                #hide
                r_w = 1:2*N_w
                r_b = 1:2*N_b
                w_tx = t_w1.result.results.result.top.requiredAsXmm2PerM/a_sh
                w_ty = t_w1.result.results.result.top.requiredAsYmm2PerM/a_sv
                w_bx = t_w1.result.results.result.bottom.requiredAsXmm2PerM/a_sh
                w_by = t_w1.result.results.result.bottom.requiredAsYmm2PerM/a_sv
                b_tx = t_b1.result.results.result.top.requiredAsXmm2PerM/a_sx
                b_ty = t_b1.result.results.result.top.requiredAsYmm2PerM/a_sy
                b_bx = t_b1.result.results.result.bottom.requiredAsXmm2PerM/a_sx
                b_by = t_b1.result.results.result.bottom.requiredAsYmm2PerM/a_sy
                in_w(a; b) = dotMultiply(larger(r_w; a); smaller(r_w; b + 1))
                in_b(a; b) = dotMultiply(larger(r_b; a); smaller(r_b; b + 1))
                U_w(a; b) = max(max(dotMultiply(w_tx; in_w(a; b))); max(dotMultiply(w_ty; in_w(a; b))); max(dotMultiply(w_bx; in_w(a; b))); max(dotMultiply(w_by; in_w(a; b))))
                U_b(a; b) = max(max(dotMultiply(b_tx; in_b(a; b))); max(dotMultiply(b_ty; in_b(a; b))); max(dotMultiply(b_bx; in_b(a; b))); max(dotMultiply(b_by; in_b(a; b))))
                n_1 = 2*u_k*(u_j + 1)
                n_2 = n_1 + 2*u_k*(u_i + 1)
                U_al = U_w(0; n_1)
                U_zl = U_w(n_1; n_2)
                U_vl = U_w(n_2; N_w)
                U_am = U_w(N_w; N_w + n_1)
                U_zm = U_w(N_w + n_1; N_w + n_2)
                U_vm = U_w(N_w + n_2; 2*N_w)
                U_bl = U_b(0; N_b)
                U_bm = U_b(N_b; 2*N_b)
                #show
                '<table style="border-collapse:collapse; font-size:0.9em;">
                '<tr style="border-bottom:1.5px solid #6b7280;"><th style="padding:1px 10px; text-align:left;">Benutting van de wapening</th><th style="padding:1px 10px; text-align:right;">leeg</th><th style="padding:1px 10px; text-align:right;">met woning</th></tr>
                '<tr><td style="padding:0 10px;">achterwand, bij de duwblokken</td><td style="padding:0 10px; text-align:right;">'nl2(U_al)'</td><td style="padding:0 10px; text-align:right;">'nl2(U_am)'</td></tr>
                '<tr><td style="padding:0 10px;">voorwand, tegen het water in</td><td style="padding:0 10px; text-align:right;">'nl2(U_vl)'</td><td style="padding:0 10px; text-align:right;">'nl2(U_vm)'</td></tr>
                '<tr><td style="padding:0 10px;">zijwanden</td><td style="padding:0 10px; text-align:right;">'nl2(U_zl)'</td><td style="padding:0 10px; text-align:right;">'nl2(U_zm)'</td></tr>
                '<tr><td style="padding:0 10px;">bodem</td><td style="padding:0 10px; text-align:right;">'nl2(U_bl)'</td><td style="padding:0 10px; text-align:right;">'nl2(U_bm)'</td></tr>
                '</table>
                UC_tr,l = max(U_al; U_vl; U_zl; U_bl)', benutting van de wapening, leeg'
                UC_tr,m = max(U_am; U_vm; U_zm; U_bm)', benutting van de wapening, met woning'
                '<i>Vlak bij de duwblokken hangt de uitkomst wat af van de fijnheid van het rekennet: een net met ongeveer vier keer zoveel knopen geeft er in het voorbeeld 5% meer. Houd daar ruimte voor.</i>
            #else
                '<b style="color:#b91c1c">Nog niet gerekend.</b> De wapening volgt uit het drielagenmodel van Open FEM Studio en staat hier zodra het antwoord er is.
            #end if
        #else
            '<b style="color:#b91c1c">Nog niet gerekend.</b> De momenten tijdens het transport rekent Open FEM Studio. Dat gebeurt in de desktop-app van Open CalcSheet Studio; in de browser staat hier geen uitkomst.
        #end if

        ## 9.3 Dwarskracht en pons in de wanden

        #hide
        d_t1 = t_w - c_nom - ø_h - ø_v/2
        k_t1 = min(1 + sqrt(200 mm/d_t1); 2)
        ρ_t1 = min(a_sv/(1000*d_t1/(1 mm)); 0.02)
        ρ_t2 = min(sqrt(a_sv*a_sh)/(1000*d_t1/(1 mm)); 0.02)
        f_t1 = f_ck/(1 N/mm^2)
        v_c1 = max(0.12*k_t1*(100*ρ_t1*f_t1)^(1/3); 0.035*k_t1^1.5*sqrt(f_t1))*N/mm^2
        v_c2 = max(0.12*k_t1*(100*ρ_t2*f_t1)^(1/3); 0.035*k_t1^1.5*sqrt(f_t1))*N/mm^2
        T_x = max(T_l; T_m)
        h_v = min(p_v/γ_w; H - T_x)
        // Afstand van het blok tot de bovenrand: ligt die binnen 2d, dan loopt de ponsomtrek tot de rand.
        c_r1 = H - z_d - h_d/2
        u_r = b_d + 2*(h_d + c_r1) + 2*π*d_t1
        u_v = 2*(b_d + h_d) + 4*π*d_t1
        aan_rand = bool(c_r1 < 2*d_t1)
        #show
        '<i>De voorwand: alle druk op een strook van een meter gaat naar de bodem, dat is veilig gerekend. De achterwand: een duwblok kan door de wand ponsen (NEN-EN 1992-1-1, 6.4).</i>
        V_v = γ_Gd*γ_w*T_x^2/2 + γ_Q*(p_v*T_x + p_v*h_v - γ_w*h_v^2/2) to kN/m', dwarskracht onderaan de voorwand, bij de grootste diepgang: staand water, stroming en opgestuwd water'
        V_c = v_c1*d_t1 to kN/m', weerstand (6.2.2)'
        UC_V,tr = V_v/V_c', benutting van de dwarskracht in de voorwand'
        #if blok_ok ≡ 1
        V_p = max(F_dl; F_dm)/2 to kN', rekenwaarde per duwblok'
        #if aan_rand ≡ 1
            β = 1.4', factor voor een last aan de rand (6.4.3)'
            u_1 = min(u_r; u_v) to mm', omtrek op 2d rond het blok, tot aan de bovenrand'
        #else
            β = 1.15', factor voor een last binnen de plaat (6.4.3)'
            u_1 = u_v to mm', omtrek op 2d rond het blok'
        #end if
        v_Ed = β*V_p/(u_1*d_t1) to N/mm^2', schuifspanning op die omtrek'
        v_Rd = v_c2 to N/mm^2', schuifspanning die het beton opneemt (6.4.4)'
        UC_pons = v_Ed/v_Rd', benutting van de pons bij een duwblok'
        #end if
        '<i>Niet getoetst bij het transport: golven, aanvaring, slepen aan bolders, hijsen, en de vaart door smal of ondiep water.</i>

        #end if
        #end if
    #end if

#else
    '<b style="color:#b91c1c">Controleer de invoer: alle maten moeten groter dan nul zijn, de wanden samen smaller dan de bak en de bodem dunner dan de bak hoog is.</b>
#end if
`;
