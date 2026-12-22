/**
 * Hoeklassen — gelaste verbinding met hoeklassen volgens NEN-EN 1993-1-8 (4.5) met de
 * Nederlandse nationale bijlage: de richtingsmethode (4.5.3.2) en de vereenvoudigde
 * methode (4.5.3.3) naast elkaar.
 *
 * Het blad rekent één las of een dubbele hoeklas van gelijke lassen, met gelijke benen.
 * De belasting staat per lasgroep: trek in de aangesloten plaat, afschuiving langs de
 * las, afschuiving dwars op de aangesloten plaat en een moment in het vlak van die
 * plaat. Een kracht langs een van de benen geeft op de keeldoorsnede σ_⊥ = τ_⊥ = n/(√2·a).
 * Twee krachten langs de twee benen tellen in de ene las op in σ_⊥ en in de andere in τ_⊥;
 * die laatste is maatgevend voor (4.1), en die toetst het blad. Bij een enkele las hangt
 * het van de richting van de dwarskracht af; het blad neemt dan ook de zwaarste.
 *
 * Een enkele hoeklas met een kracht dwars op de lasas buigt om de laswortel (4.12). Dat
 * toetst het blad niet: zonder de verklaring dat die buiging is opgevangen, geeft het
 * 'niet getoetst'.
 *
 * De vergelijking met gepubliceerde rekenvoorbeelden staat in docs/staalverbindingen.md,
 * de handberekeningen in scripts/check-staalverbindingen.mjs.
 *
 * Op papier beknopt: invoer in kolommen, per toets een regel en de samenvatting in één
 * tabel. Uitleg staat alleen op het scherm.
 */

export const hoeklassen = `"Hoeklassen — gelaste verbinding volgens EN 1993-1-8

'<i>Een hoeklas of een dubbele hoeklas met gelijke benen, getoetst met de richtingsmethode en met de vereenvoudigde methode. De belasting werkt op de lasgroep als geheel.</i><span class="alleen-scherm"></span>

@svg
<svg class="alleen-scherm" viewBox="0 0 470 200" style="width:100%; max-width:560px; font-family:sans-serif; font-size:11px;">
  <rect x="20" y="150" width="200" height="16" style="fill:#94a3b8; stroke:#64748b; stroke-width:0.6"/>
  <rect x="112" y="40" width="16" height="110" style="fill:#cbd5e1; stroke:#64748b; stroke-width:0.6"/>
  <path d="M112 150h-22l22-22zM128 150h22l-22-22z" style="fill:#5eaaa0; stroke:#2f7f73; stroke-width:0.6"/>
  <path d="M112 150l-11-11" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="a" x="92" y="134" text-anchor="end" style="fill:#b45309">a</text>
  <path d="M120 34v-24m-4 7 4-7 4 7" style="stroke:#0f766e; stroke-width:2; fill:none"/>
  <text data-invoer="N_Ed" x="127" y="20" style="fill:#0f766e">N<tspan dy="3" font-size="8">Ed</tspan></text>
  <path d="M136 70h30m-7-4 7 4-7 4" style="stroke:#0f766e; stroke-width:2; fill:none"/>
  <text data-invoer="V_dw" x="170" y="74" style="fill:#0f766e">V<tspan dy="3" font-size="8">dw</tspan></text>
  <rect x="270" y="150" width="190" height="16" style="fill:#94a3b8; stroke:#64748b; stroke-width:0.6"/>
  <rect x="290" y="40" width="150" height="110" style="fill:#cbd5e1; stroke:#64748b; stroke-width:0.6"/>
  <path d="M290 150h150" style="stroke:#5eaaa0; stroke-width:5"/>
  <path d="M290 180H440M290 177v6M440 177v6" style="stroke:#b45309; stroke-width:0.9; fill:none"/>
  <text data-invoer="l_las" x="365" y="192" text-anchor="middle" style="fill:#b45309">l<tspan dy="3" font-size="8">las</tspan></text>
  <path d="M365 34v-24m-4 7 4-7 4 7" style="stroke:#0f766e; stroke-width:2; fill:none"/>
  <text data-invoer="N_Ed" x="372" y="20" style="fill:#0f766e">N<tspan dy="3" font-size="8">Ed</tspan></text>
  <path d="M310 136h34m-7-4 7 4-7 4" style="stroke:#0f766e; stroke-width:2; fill:none"/>
  <text data-invoer="V_par" x="348" y="140" style="fill:#0f766e">V<tspan dy="3" font-size="8">par</tspan></text>
  <path d="M354 76a20 20 0 1 1 0 36" style="stroke:#0f766e; stroke-width:2; fill:none"/>
  <path d="M348 71l7 5-7 6" style="stroke:#0f766e; stroke-width:2; fill:none"/>
  <text data-invoer="M_Ed" x="357" y="98" style="fill:#0f766e">M<tspan dy="3" font-size="8">Ed</tspan></text>
</svg>
@end
#hide
kleur(u) = if(u > 1; "#b91c1c"; if(u > 0.9; "#b45309"; "#047857"))
oordeel(u) = if(u ≤ 1; "voldoet"; "voldoet niet")
'Naar boven afgerond: 1,004 staat er als 1,01 en nooit als 1,00.
ru(u) = ceil(u*100)/100
#show

# 1. Invoer

'<h6>Staal en las</h6>
@select staalsoort "Staalsoort van het zwakste aangesloten deel"
  S235 = 235
  S275 = 275
  S355 = 355
  S420 = 420
  S460 = 460
  Andere, eigen waarden = 0
@end
#if staalsoort ≡ 0
    f_u = ?{490}*(N/mm^2)', treksterkte<span class="kolom-3"></span>'
    β_w = ?{0.9}', correlatiefactor<span class="alleen-scherm">, tabel 4.1</span><span class="kolom-3"></span>'
#else
    #hide
    'Tabel 3.1 van EN 1993-1-1 (t ≤ 40 mm) en tabel 4.1: staalsoort | f_u | β_w.
    staaltabel = [235; 275; 355; 420; 460 | 360; 430; 490; 520; 540 | 0.8; 0.85; 0.9; 1.0; 1.0]
    f_u = hlookup(staaltabel; staalsoort; 1; 2)*(1 N/mm^2)
    β_w = hlookup(staaltabel; staalsoort; 1; 3)
    #show
#end if
a = ?{5}*(mm)', keeldoorsnede<span class="alleen-scherm">, de hoogte van de ingeschreven driehoek (4.5.2)</span><span class="kolom-3"></span>'
l_las = ?{200}*(mm)', lengte van één las<span class="kolom-3"></span>'
@select n_las "Aantal lassen"
  Dubbele hoeklas, aan weerszijden van de plaat = 2
  Enkele hoeklas = 1
@end
#if n_las ≡ 1
    @select exc "Buiging om de laswortel bij de enkele las (4.12)"
      Niet opgevangen = 0
      Opgevangen: een omlopende las, of een deel dat niet kan verdraaien = 1
    @end
#else
    #hide
    exc = 1
    #show
#end if
@select eindkraters "Volle keeldoorsnede over de hele lengte"
  Ja, ook aan de einden = 1
  Nee, de einden tellen niet mee = 0
@end
@select overlap "Lange las in een overlapnaad"
  Nee = 0
  Ja, de las draagt in de krachtrichting over = 1
@end
'<i>Zonder volle keeldoorsnede aan de einden rekent het blad met l − 2a (4.5.1(1)). Bij een overlapnaad langer dan 150a neemt de weerstand af met β<sub>Lw,1</sub> (4.11).</i><span class="alleen-scherm"></span>

'<h6>Belasting op de lasgroep, UGT</h6>
N_Ed = ?{150}*(kN)', trek of druk in de aangesloten plaat<span class="alleen-scherm">, loodrecht op de lasas</span><span class="kolom-2"></span>'
V_par = ?{0}*(kN)', afschuiving langs de las<span class="kolom-2"></span>'
V_dw = ?{0}*(kN)', afschuiving dwars op de aangesloten plaat<span class="alleen-scherm">, loodrecht op de lasas</span><span class="kolom-2"></span>'
M_Ed = ?{0}*(kN*m)', moment in het vlak van de aangesloten plaat<span class="alleen-scherm">; de kracht per lengte verloopt lineair over de las</span><span class="kolom-2"></span>'
@select methode "Maatgevende methode"
  Richtingsmethode (4.5.3.2) = 1
  Vereenvoudigde methode (4.5.3.3) = 2
@end

#hide
ok_las = bool(a > 0 mm)*bool(l_las > 0 mm)*bool(f_u > 0 N/mm^2)*bool(β_w > 0)
l_eff = if(eindkraters ≡ 1; l_las; l_las - 2*a)
ok_lengte = bool(l_eff > 0 mm)
invoer_ok = ok_las*ok_lengte
#show

#if invoer_ok ≡ 1
    #pre
    @3d
    eenheid mm
    camera iso
    hoogte 300
    raster uit
    assen uit
    // de platen: de dikte is niet ingevoerd en volgt de las
    doos {{-20 mm}} {{-50 mm - 4*a}} {{-2*a - 4 mm}} {{l_las + 40 mm}} {{100 mm + 8*a}} {{2*a + 4 mm}} staal
    doos {{-20 mm}} {{-a - 2 mm}} 0 {{l_las + 40 mm}} {{2*a + 4 mm}} {{70 mm + 8*a}} staal
    // de las als kwartronde rups met been a·√2, langs x; de enkele las ligt aan de voorkant
    buis 0 {{-a - 2 mm}} 0 {{l_las}} {{-a - 2 mm}} 0 {{2.83*a}} #0f766e
    #if n_las ≡ 2
    buis 0 {{a + 2 mm}} 0 {{l_las}} {{a + 2 mm}} 0 {{2.83*a}} #0f766e
    #end if
    @end
    '<i>De las in 3D: een staande plaat op een onderplaat, met de ingevoerde keeldoorsnede en laslengte. De dikte van de platen is niet ingevoerd en is getekend naar de las. Draai het beeld met de muis.</i>
    #show
    # 2. Krachten per las

    #hide
    γ_M2 = 1.25
    //@nb γ_M2 2.2(2)
    β_Lw = if(overlap ≡ 1; min(1; max(1.2 - 0.2*l_las/(150*a); 0)); 1)
    #show
    f_u'<span class="kolom-4"></span>'
    β_w', tabel 4.1<span class="kolom-4"></span>'
    γ_M2', 2.2 (NB)<span class="kolom-4"></span>'
    l_eff', 4.5.1<span class="kolom-4"></span>'
    #if overlap ≡ 1
        β_Lw', (4.9)<span class="alleen-scherm">, 1,2 − 0,2·L<sub>j</sub>/(150a), ten hoogste 1</span><span class="kolom-4"></span>'
    #end if
    n_N = abs(N_Ed)/(n_las*l_eff) + 6*abs(M_Ed)/(n_las*l_eff^2) to N/mm', in de plaatrichting<span class="alleen-scherm">, uit N en M, aan het zwaarste einde van de las</span>'
    n_dw = abs(V_dw)/(n_las*l_eff) to N/mm', dwars op de plaat'
    n_par = abs(V_par)/(n_las*l_eff) to N/mm', langs de las'

    # 3. Richtingsmethode

    σ_lr = abs(n_N - n_dw)/(sqrt(2)*a) to N/mm^2', σ<sub>⊥</sub> in de zwaarste las<span class="alleen-scherm">, loodrecht op de keeldoorsnede; de twee krachten werken daar tegen elkaar in</span>'
    τ_lr = (n_N + n_dw)/(sqrt(2)*a) to N/mm^2', τ<sub>⊥</sub> in die las<span class="alleen-scherm">, in de keeldoorsnede, loodrecht op de lasas; de twee krachten tellen daar op</span>'
    τ_par = n_par/a to N/mm^2', τ<sub>∥</sub><span class="alleen-scherm">, in de keeldoorsnede, langs de lasas</span>'
    σ_v = sqrt(σ_lr^2 + 3*(τ_lr^2 + τ_par^2)) to N/mm^2', (4.1)'
    f_w,d = β_Lw*f_u/(β_w*γ_M2) to N/mm^2', grenswaarde (4.1)'
    σ_lr,m = (n_N + n_dw)/(sqrt(2)*a) to N/mm^2', grootste σ<sub>⊥</sub><span class="alleen-scherm">, in de andere las</span>'
    f_lr,d = 0.9*f_u/γ_M2 to N/mm^2', grenswaarde voor σ<sub>⊥</sub>'
    UC_r = max(σ_v/f_w,d; σ_lr,m/f_lr,d)', richtingsmethode'

    # 4. Vereenvoudigde methode

    F_w,Ed = sqrt(n_N^2 + n_dw^2 + n_par^2) to N/mm', resultante per lengte'
    f_vw,d = β_Lw*f_u/(sqrt(3)*β_w*γ_M2) to N/mm^2', (4.4)'
    F_w,Rd = f_vw,d*a to N/mm', (4.3)'
    UC_v = F_w,Ed/F_w,Rd', vereenvoudigde methode'

    # 5. Uitvoering van de las

    #hide
    l_min = max(30 mm; 6*a)
    UC_a = 3 mm/a
    UC_l = l_min/l_eff
    UC_hoogst = max(if(methode ≡ 1; UC_r; UC_v); UC_a; UC_l)
    'Een enkele las met een kracht dwars op de lasas, zonder dat de buiging om de wortel is opgevangen.
    wortel_open = bool(n_las ≡ 1)*bool(exc ≡ 0)*bool(n_N + n_dw > 0 N/mm)
    #show
    l_min', kleinste lengte, 4.5.1(2)<span class="kolom-2"></span>'
    UC_det = max(UC_a; UC_l)'<span class="alleen-scherm">, keeldoorsnede ten minste 3 mm (4.5.2(2)) en de lengte ten minste 30 mm en 6a</span><span class="kolom-2"></span>'

    # 6. Samenvatting

    '<table style="width:100%; border-collapse:collapse; font-size:0.9em; line-height:1.15;">
    '<tr style="border-bottom:2px solid #374151;"><th style="text-align:left; padding:2px 8px;">Toets</th><th style="text-align:left; padding:2px 8px;">Artikel</th><th style="text-align:right; padding:2px 8px;">UC</th><th style="text-align:left; padding:2px 8px;">Uitkomst</th></tr>
    #if methode ≡ 1
        '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Richtingsmethode</td><td style="padding:1px 8px;">4.5.3.2</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_r)'">'ru(UC_r)'</td><td style="padding:1px 8px; color:'kleur(UC_r)'">'oordeel(UC_r)'</td></tr>
        '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Vereenvoudigde methode</td><td style="padding:1px 8px;">4.5.3.3</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; color:#64748b;">'ru(UC_v)'</td><td style="padding:1px 8px; color:#64748b;">ter vergelijking</td></tr>
    #else
        '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Richtingsmethode</td><td style="padding:1px 8px;">4.5.3.2</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; color:#64748b;">'ru(UC_r)'</td><td style="padding:1px 8px; color:#64748b;">ter vergelijking</td></tr>
        '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Vereenvoudigde methode</td><td style="padding:1px 8px;">4.5.3.3</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_v)'">'ru(UC_v)'</td><td style="padding:1px 8px; color:'kleur(UC_v)'">'oordeel(UC_v)'</td></tr>
    #end if
    '<tr style="border-bottom:1px solid #e5e7eb;"><td style="padding:1px 8px;">Keeldoorsnede en lengte</td><td style="padding:1px 8px;">4.5.1, 4.5.2</td><td style="padding:1px 8px; text-align:right; white-space:nowrap; font-weight:700; color:'kleur(UC_det)'">'ru(UC_det)'</td><td style="padding:1px 8px; color:'kleur(UC_det)'">'oordeel(UC_det)'</td></tr>
    '</table>

    #if UC_hoogst > 1
        UC_max = ru(UC_hoogst)'<span class="alleen-scherm"></span>'
        UC_max'<span class="alleen-afdruk"></span>'
        '<span class="alleen-scherm"><b>Maatgevende UC = 'UC_max'</b></span><span class="oordeel" style="color: red"> > 1.0 → <b>Las voldoet niet</b></span>
    #else if wortel_open ≡ 0
        UC_max = ru(UC_hoogst)'<span class="alleen-scherm"></span>'
        UC_max'<span class="alleen-afdruk"></span>'
        '<span class="alleen-scherm"><b>Maatgevende UC = 'UC_max'</b></span><span class="oordeel" style="color: green"> ≤ 1.0 → <b>Las voldoet</b></span>
    #else
        '<span class="oordeel" style="color:#b45309"><b>Eindoordeel: niet getoetst</b></span>. De hoogste UC van de overige toetsen is 'ru(UC_hoogst)'.
        'Een enkele hoeklas met een kracht dwars op de lasas buigt om de laswortel (4.12), en dat toetst dit blad niet.
    #end if
    'Buiten dit blad: de sterkte van de aangesloten platen zelf, de buiging om de laswortel bij een enkele hoeklas (4.12), lassen met ongelijke benen, stompe lassen, vermoeiing en brand.
#else
    # 2. Invoercontrole
    #if ok_las ≡ 0
        '<span style="color:#b91c1c">Ongeldig: de keeldoorsnede, de laslengte, de treksterkte en de correlatiefactor moeten groter zijn dan 0.</span>
    #end if
    #if ok_lengte ≡ 0
        '<span style="color:#b91c1c">Ongeldig: zonder de einden blijft er geen laslengte over.</span>
    #end if
    '<span class="oordeel" style="color:#b91c1c"><b>Eindoordeel: ongeldige invoer, niet getoetst</b></span>
#end if
`;
