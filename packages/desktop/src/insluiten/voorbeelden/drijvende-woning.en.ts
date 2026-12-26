/**
 * Lesblad in het Engels: dezelfde berekening als drijvende-woning.ts, met Engelse namen
 * en uitleg. Wijzig beide samen. Geen apostrof in de tekstregels: die opent een waarde.
 */

export const drijvendeWoningEn = `"Floating home — draught and stability

'<i>A home on a hollow concrete hull floats because the hull pushes aside as much water as the whole home weighs. Change the dimensions and weights below and watch what happens to the draught, the freeboard and the heel. The drawing moves along.</i>

# 1. Input

## 1.1 The concrete hull

L = ?{12}*(m)', length of the hull'
B = ?{7}*(m)', width of the hull'
H = ?{2}*(m)', height of the hull'
t_w = ?{200}*(mm)', wall thickness'
t_b = ?{250}*(mm)', bottom thickness'
γ_c = ?{25}*(kN/m^3)', unit weight of reinforced concrete'

## 1.2 The home and the loading

G_h = ?{350}*(kN)', weight of the home on the hull'
z_h = ?{3.2}*(m)', height of the centre of gravity of the home, measured from the bottom of the hull'
q = ?{1}*(kN/m^2)', uniformly distributed load on the floor: furniture and occupants'
P = ?{20}*(kN)', extra load on one side, for example a group of people on the terrace'
e = ?{3}*(m)', distance of that load from the centre of the hull'

@select water "Type of water"
  Fresh water = 1000
  Sea water = 1025
@end

## 1.3 Concrete and reinforcement

@select concrete "Concrete strength class"
  C30/37 = 30
  C25/30 = 25
  C35/45 = 35
  C40/50 = 40
@end
c_nom = ?{35}*(mm)', concrete cover, according to the exposure class of the project'
@select reinf_type "Type of reinforcement"
  Meshes = 1
  Custom bars = 2
@end
#if reinf_type ≡ 1
@select mesh "Mesh: bar diameter and spacing, in both directions"
  ø12-100 = 12100
  ø8-150 = 8150
  ø10-150 = 10150
  ø10-100 = 10100
  ø12-150 = 12150
@end
l_mesh = ?{5000}*(mm)', length of a mesh sheet, the size from the supplier'
b_mesh = ?{2150}*(mm)', width of a mesh sheet, the size from the supplier'
o_mesh = ?{500}*(mm)', overlap of the meshes; check it with the module Anchorage and lap length'
#else
ø_x = ?{12}*(mm)', bar diameter of the bars along the length (x)'
s_x = ?{100}*(mm)', bar spacing of the bars along the length'
ø_y = ?{12}*(mm)', bar diameter of the bars across (y)'
s_y = ?{100}*(mm)', bar spacing of the bars across'
#end if
@select reinf_wall "Reinforcement of the walls"
  Same as the bottom = 1
  Own bars = 2
@end
#if reinf_wall ≡ 2
ø_h = ?{12}*(mm)', bar diameter of the horizontal bars in the walls'
s_h = ?{100}*(mm)', bar spacing of the horizontal bars'
ø_v = ?{12}*(mm)', bar diameter of the vertical bars in the walls'
s_v = ?{100}*(mm)', bar spacing of the vertical bars'
#end if
@select wall_top "Top edge of the walls"
  Free = 0
  Supported by the floor of the home = 1
@end

## 1.4 Transport by water

@select transport "Transport with a pusher tug"
  Include = 1
  Leave out = 0
@end
#if transport ≡ 1
v_t = ?{12}*(km/h)', speed over the ground'
v_s = ?{0}*(km/h)', current against the direction of travel'
k_d = ?{1.5}', factor on the pushing force for speeding up, braking, waves and small bumps; an assumption, agree it with the carrier'
z_d = ?{1.4}*(m)', height of the centre of the push pads above the underside of the hull'
a_d = ?{3}*(m)', centre-to-centre distance of the two push pads'
b_d = ?{0.5}*(m)', width of a push pad'
h_d = ?{0.6}*(m)', height of a push pad'
#end if

#hide
input_ok = bool(L > 0 m)*bool(B > 0 m)*bool(H > 0 m)*bool(t_w > 0 mm)*bool(t_b > 0 mm)*bool(2*t_w < B)*bool(t_b < H)
#show

#if input_ok ≡ 1

    # 2. The weight

    '<i>First we add up everything the hull has to carry: the concrete of the hull itself, the home, the load on the floor and the extra load on one side.</i>

    V_hull = L*B*t_b + 2*t_w*(L + B - 2*t_w)*(H - t_b) to m^3', volume of concrete: bottom plus four walls'
    G_hull = γ_c*V_hull to kN', weight of the hull'
    Q = q*L*B to kN', load on the floor'
    W = G_hull + G_h + Q + P to kN', total weight'

    # 3. The draught

    '<i>The law of Archimedes: a floating body sinks until the weight of the displaced water equals its own weight. For a rectangular hull the displaced volume is L × B × T, so T = W / (γ<sub>w</sub> × L × B).</i>

    #hide
    ρ_w = water*(1 kg/m^3)
    #show
    ρ_w', density of the water'
    γ_w = ρ_w*(9.81 m/s^2) to kN/m^3', weight of one cubic metre of water'
    T = W/(γ_w*L*B) to m', draught: how deep the hull lies in the water'
    f = H - T to m', freeboard: how much hull sticks out above the water'

    #if T ≥ H
        '<b style="color:#b91c1c">The hull is overloaded: the draught is larger than the height of the hull, so it fills up and sinks. Make the hull bigger or the home lighter.</b>
    #else

        # 4. Stability

        '<i>A floating home must right itself after a push. That depends on three points on the centre line, measured from the keel K (the bottom of the hull): the centre of gravity G of everything together, the centre of buoyancy B (the centre of the displaced water) and the metacentre M. As long as M lies above G, the metacentric height GM is positive and the home rights itself.</i>

        #hide
        z_hull = (L*B*t_b*t_b/2 + 2*t_w*(L + B - 2*t_w)*(H - t_b)*(t_b + (H - t_b)/2))/V_hull to m
        #show
        z_hull', centre of gravity of the hull: the bottom at half its thickness, the walls at half their height, weighted by volume'
        KG = (G_hull*z_hull + G_h*z_h + (Q + P)*H)/W to m', centre of gravity of everything together; the loads stand on the floor'
        KB = T/2 to m', centre of buoyancy: halfway the draught'
        I_w = L*B^3/12 to m^4', second moment of area of the waterplane about the long axis'
        V_w = L*B*T to m^3', displaced volume of water'
        BM = I_w/V_w to m', distance from the centre of buoyancy to the metacentre'
        GM = KB + BM - KG to m', metacentric height'

        '<i>A wide hull has a large second moment of area and so a high metacentre: make B smaller and watch GM drop. A tall, heavy home lifts G and works the other way.</i>

        #if GM ≤ 0 m
            '<b style="color:#b91c1c">GM is not positive: the home is unstable and capsizes. Make the hull wider or bring the weight down.</b>
        #else

            # 5. Heel from the extra load

            '<i>The load P at distance e gives a heeling moment P × e. The home heels until the righting moment W × GM × tan φ is just as large.</i>

            t_φ = P*e/(W*GM)', tangent of the heel angle'
            #hide
            // In degrees, whatever angle unit the app uses: atan(1) is 45° or π/4.
            φ = atan(t_φ)/atan(1)*45
            #show
            φ', heel angle in degrees'
            f_low = f - B/2*t_φ to m', freeboard on the low side'

            #if f_low ≤ 0 m
                '<b style="color:#b91c1c">On the low side the edge goes under water: reduce the load or the distance e, or make the hull higher.</b>
            #end if

            ## 5.1 The home in 3D

            #hide
            // Rotate about the long axis through the centre of the waterline, without angle functions:
            // cos φ and sin φ from tan φ. Local: y' across, z' up from the waterline.
            c_r = 1/sqrt(1 + t_φ^2)
            s_rot = t_φ/sqrt(1 + t_φ^2)
            Ln = L/(1 m)
            Bn = B/(1 m)
            Tn = T/(1 m)
            hv = H/(1 m) - Tn
            tw = t_w/(1 m)
            tb = t_b/(1 m)
            hh = max(2*(z_h/(1 m) - H/(1 m)); 1)
            yr(y; z) = y*c_r + z*s_rot
            zr(y; z) = z*c_r - y*s_rot
            zm = -Tn + tb + (H/(1 m) - tb)/2
            ep = max(min(e/(1 m); Bn/2 - 0.15); -Bn/2 + 0.15)
            #show
            @3d
            eenheid m
            camera iso
            hoogte 340
            raster uit
            assen uit
            // the water around the hull: four planes at the waterline, with a hole where the hull passes through the water.
            // A sloping wall crosses the waterline at y = ±(B/2)/cos φ.
            plaat -3 {{-Bn/2 - 3}} -0.02 {{Ln + 6}} {{3 + Bn/2 - Bn/2/c_r}} 0.02 #7dd3fc
            plaat -3 {{Bn/2/c_r}} -0.02 {{Ln + 6}} {{3 + Bn/2 - Bn/2/c_r}} 0.02 #7dd3fc
            plaat -3 {{-Bn/2/c_r}} -0.02 3 {{Bn/c_r}} 0.02 #7dd3fc
            plaat {{Ln}} {{-Bn/2/c_r}} -0.02 3 {{Bn/c_r}} 0.02 #7dd3fc
            // the hull: bottom and four walls, each a prism across the long axis
            balk {{Ln/2}} {{yr(-Bn/2; -Tn + tb/2)}} {{zr(-Bn/2; -Tn + tb/2)}} {{Ln/2}} {{yr(Bn/2; -Tn + tb/2)}} {{zr(Bn/2; -Tn + tb/2)}} {{Ln}} {{tb}} beton
            balk {{Ln/2}} {{yr(-Bn/2; zm)}} {{zr(-Bn/2; zm)}} {{Ln/2}} {{yr(-Bn/2 + tw; zm)}} {{zr(-Bn/2 + tw; zm)}} {{Ln}} {{H/(1 m) - tb}} beton
            balk {{Ln/2}} {{yr(Bn/2 - tw; zm)}} {{zr(Bn/2 - tw; zm)}} {{Ln/2}} {{yr(Bn/2; zm)}} {{zr(Bn/2; zm)}} {{Ln}} {{H/(1 m) - tb}} beton
            balk {{tw/2}} {{yr(-Bn/2 + tw; zm)}} {{zr(-Bn/2 + tw; zm)}} {{tw/2}} {{yr(Bn/2 - tw; zm)}} {{zr(Bn/2 - tw; zm)}} {{tw}} {{H/(1 m) - tb}} beton
            balk {{Ln - tw/2}} {{yr(-Bn/2 + tw; zm)}} {{zr(-Bn/2 + tw; zm)}} {{Ln - tw/2}} {{yr(Bn/2 - tw; zm)}} {{zr(Bn/2 - tw; zm)}} {{tw}} {{H/(1 m) - tb}} beton
            // the home on the hull
            balk {{Ln/2}} {{yr(-0.35*Bn; hv + hh/2)}} {{zr(-0.35*Bn; hv + hh/2)}} {{Ln/2}} {{yr(0.35*Bn; hv + hh/2)}} {{zr(0.35*Bn; hv + hh/2)}} {{0.9*Ln}} {{hh}} hout
            // the extra load P on one side
            pijl {{Ln - 0.3}} {{yr(ep; hv + 1.5)}} {{zr(ep; hv + 1.5)}} {{Ln - 0.3}} {{yr(ep; hv)}} {{zr(ep; hv)}} last
            tekst {{Ln - 0.3}} {{yr(ep; hv + 1.8)}} {{zr(ep; hv + 1.8)}} "P = {{P/(1 kN)}} kN, φ = {{round(φ; 2)}}°"
            @end
            '<i>The home as it lies in the water, with the heel calculated above. The blue plane is the water at the waterline, around the hull: what is below it is the draught. Turn the view with the mouse, or choose Side to look straight from the side; make P or e larger and watch the home heel further.</i>

        #end if
    #end if

    # 6. Cross-section

    #hide
    Ln = L/(1 m)
    Bn = B/(1 m)
    Hn = H/(1 m)
    Tn = min(T/(1 m); Hn)
    hn = max(2*(z_h/(1 m) - Hn); 1)
    s_d = min(380/Bn; 200/(Hn + hn))
    x0 = 240
    yw = 160
    yb = yw + Tn*s_d
    yt = yb - Hn*s_d
    angle = if(T < H; if(GM > 0 m; atan(P*e/(W*GM))/atan(1)*45; 0); 0)
    kg_y = yb - KG/(1 m)*s_d
    kb_y = yb - T/(2 m)*s_d
    km_y = if(T < H; yb - (T/(2 m) + L*B^3/12/(L*B*T)/(1 m))*s_d; yb)
    xp = x0 + max(min(e/(1 m); Bn/2); -Bn/2)*s_d
    #show
    '<svg viewBox="0 0 480 300" xmlns="http://www.w3.org/2000/svg" style="width:100%; max-width:560px; font-family:sans-serif; font-size:11px;">
    '  <rect x="0" y="'yw'" width="480" height="'300 - yw'" style="fill:#bae6fd"/>
    '  <line x1="0" y1="'yw'" x2="480" y2="'yw'" style="stroke:#0284c7; stroke-width:1.4"/>
    '  <g transform="rotate('angle' 'x0' 'yw')">
    '    <rect x="'x0 - Bn*s_d/2'" y="'yt'" width="'Bn*s_d'" height="'Hn*s_d'" style="fill:#d6d3d1; stroke:#57534e; stroke-width:1"/>
    '    <rect x="'x0 - Bn*s_d/2 + max(t_w/(1 m)*s_d; 2)'" y="'yt'" width="'Bn*s_d - 2*max(t_w/(1 m)*s_d; 2)'" height="'Hn*s_d - max(t_b/(1 m)*s_d; 2)'" style="fill:#f5f5f4; stroke:#a8a29e; stroke-width:0.6"/>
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
    '  <text x="6" y="'yw - 5'" style="fill:#0369a1">waterline</text>
    '  <path d="M'x0 + Bn*s_d/2 + 16' 'yw'V'yb'M'x0 + Bn*s_d/2 + 12' 'yw'h8M'x0 + Bn*s_d/2 + 12' 'yb'h8" style="stroke:#b45309; stroke-width:1; fill:none"/>
    '  <text x="'x0 + Bn*s_d/2 + 22'" y="'(yw + yb)/2 + 4'" style="fill:#b45309">T</text>
    '</svg>

    '<i>Blue is the water, around the hull. G is the centre of gravity, B the centre of buoyancy and M the metacentre. The home heels about the waterline under the extra load P.</i>

    #if T < H

        # 7. Reinforcement of the bottom

        '<i>The water pushes the bottom upwards. The walls hold the edges of the bottom, so the bottom bends between the walls, like a floor, but the other way round: the tension is at the top, on the inside. Open FEM Studio calculates the moments in the bottom slab and then, with the three-layer model, how much reinforcement is needed.</i>

        #hide
        f_ck = concrete*N/mm^2
        f_cm = f_ck + 8 N/mm^2
        E_cm = 22000*((f_cm/MPa)/10)^0.3*N/mm^2
        f_cd = f_ck/1.5
        f_yd = 500 N/mm^2/1.15
        ν_1 = 1 - f_ck/(250 N/mm^2)
        γ_G = if(CC ≡ 1; 1.1; if(CC ≡ 3; 1.3; 1.2))
        γ_Ga = if(CC ≡ 1; 1.2; if(CC ≡ 3; 1.5; 1.35))
        γ_Q = if(CC ≡ 1; 1.35; if(CC ≡ 3; 1.65; 1.5))
        #if reinf_type ≡ 1
            // A mesh has the same bar in both directions: the code is diameter·1000 + spacing.
            ø_x = floor(mesh/1000)*(1 mm)
            ø_y = ø_x
            s_x = mod(mesh; 1000)*(1 mm)
            s_y = s_x
        #else
            l_mesh = L
            b_mesh = B
            o_mesh = 0 mm
        #end if
        // The centre of a layer (two bars on top of each other) lies on average at c + ¾·ø_x + ¼·ø_y from the face.
        a_w = c_nom + 3*ø_x/4 + ø_y/4
        #if reinf_wall ≡ 1
            ø_h = ø_x
            s_h = s_x
            ø_v = ø_y
            s_v = s_y
        #end if
        // In the walls the horizontal bars lie on the outside of each layer.
        a_ww = c_nom + 3*ø_h/4 + ø_v/4
        a_sh = 1000*π*(ø_h/(1 mm))^2/(4*s_h/(1 mm))
        a_sv = 1000*π*(ø_v/(1 mm))^2/(4*s_v/(1 mm))
        a_sx = 1000*π*(ø_x/(1 mm))^2/(4*s_x/(1 mm))
        a_sy = 1000*π*(ø_y/(1 mm))^2/(4*s_y/(1 mm))
        p_G = (G_hull + G_h)/(L*B) to kN/m^2
        p_Q = (Q + P)/(L*B) to kN/m^2
        #show
        γ_Gd = max(γ_Ga; γ_G)', load factor permanent (EN 1990, 6.10a, consequence class of the project)'
        γ_Q', load factor variable'
        p_G', water pressure from the permanent weight'
        p_Q', water pressure from the variable load'
        #if reinf_type ≡ 1
            'Reinforcement top and bottom: meshes ø'ø_x/(1 mm)' – 'round(s_x/(1 mm))' mm of 'round(l_mesh/(1 mm))' × 'round(b_mesh/(1 mm))' mm with 'round(o_mesh/(1 mm))' mm overlap, that is 'round(a_sx)' mm²/m per direction.
        #else
            'Reinforcement top and bottom: custom bars, along the length ø'ø_x/(1 mm)' – 'round(s_x/(1 mm))' mm ('round(a_sx)' mm²/m) and across ø'ø_y/(1 mm)' – 'round(s_y/(1 mm))' mm ('round(a_sy)' mm²/m).
        #end if
        'Reinforcement of the walls, inside and outside: horizontal ø'ø_h/(1 mm)' – 'round(s_h/(1 mm))' mm ('round(a_sh)' mm²/m) and vertical ø'ø_v/(1 mm)' – 'round(s_v/(1 mm))' mm ('round(a_sv)' mm²/m).

        ## 7.1 The reinforcement of the hull in 3D

        #hide
        // Outside (water side) blue, inside red: in the bottom below and above, in the walls outside and inside.
        // Per layer the bars in x (spacing s_x) and on them those in y (spacing s_y).
        z_o1 = c_nom + ø_x/2
        z_o2 = c_nom + ø_x + ø_y/2
        z_b1 = t_b - c_nom - ø_x/2
        z_b2 = t_b - c_nom - ø_x - ø_y/2
        // Meshes in the bottom: each sheet separately, l_mesh in x and b_mesh in y, shifted by the length minus the overlap.
        st_x = l_mesh - o_mesh
        st_y = b_mesh - o_mesh
        p_x = if(L - 2*c_nom > l_mesh; ceil((L - 2*c_nom - l_mesh)/st_x); 0)
        p_y = if(B - 2*c_nom > b_mesh; ceil((B - 2*c_nom - b_mesh)/st_y); 0)
        x0(i) = c_nom + i*st_x
        x1(i) = min(c_nom + i*st_x + l_mesh; L - c_nom)
        y0(j) = c_nom + j*st_y
        y1(j) = min(c_nom + j*st_y + b_mesh; B - c_nom)
        // The walls: horizontal bars at spacing s_h and vertical ones at s_v, on both faces at the cover.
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
        // the hull as an outline: outside at the bottom and top, the corners and the inner rim on top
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
        // the bottom
        #if reinf_type ≡ 1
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
        // the four walls: horizontal bars all round, then the vertical ones in the long and the short walls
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
        '<i>The reinforcement of the whole hull: blue on the outside, where the water presses against the hull, red on the inside. In the bottom the meshes or bars are drawn as chosen; in the walls the horizontal bars lie on the outside of each layer and the vertical ones inside them, drawn as continuous. Below, the sheet checks first the bottom and then the walls. Turn and zoom the view with the mouse.</i>

        '<i>The model: the bottom as a slab of L × B, supported on the walls along its four edges. Load case G is the water pressure from everything permanent, with the self-weight of the bottom downwards; case Q the water pressure from the floor load and the extra load, uniformly distributed. The heel and the fixity in the walls are not included; the fixity is dealt with at the walls.</i>

        @fem bottom
          materiaal E_cm; 0.2
          maas 0.5 m
          plaat 0; 0; L; B; t_b
          lijnsteun 0; 0; L; 0
          lijnsteun 0; B; L; B
          lijnsteun 0; 0; 0; B
          lijnsteun L; 0; L; B
          geval G
            vlaklast -p_G
            eigengewicht γ_c
          geval Q
            vlaklast -p_Q
          combinatie ULS = γ_Gd*G + γ_Q*Q
          beeld ULS my
        @end

        #hide
        // Without an answer from Open FEM Studio bottom_ULS_my_min does not exist: then calculated is not 1.
        calculated = bool(bottom_ULS_my_min < 0 kN)
        #show

        #if calculated ≡ 1
            #hide
            // Two points: the centre of the bottom (the largest span moment) and close to a corner (the twisting).
            x_c = 0.25 m
            MX = [fem_waarde(bottom; "ULS"; "mx"; L/2; B/2); fem_waarde(bottom; "ULS"; "mx"; x_c; x_c)]
            MY = [fem_waarde(bottom; "ULS"; "my"; L/2; B/2); fem_waarde(bottom; "ULS"; "my"; x_c; x_c)]
            MXY = [fem_waarde(bottom; "ULS"; "mxy"; L/2; B/2); fem_waarde(bottom; "ULS"; "mxy"; x_c; x_c)]
            #show
            m_y,centre = take(1; MY)', moment across the hull at the centre; negative is tension at the top'
            m_x,centre = take(1; MX)', moment along the hull at the centre'
            m_xy,corner = take(2; MXY)', twisting moment near the corner'

            #if 4*a_w ≥ t_b
                '<b style="color:#b91c1c">The two reinforcement meshes do not fit in the bottom:</b> top and bottom together 'round(4*a_w/(1 mm))' mm, the bottom is 'round(t_b/(1 mm))' mm. Choose a thinner bar, less cover or a thicker bottom.
            #else
            @kern reinf = solve_native_fem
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
              inputs.input.thicknessMm = t_b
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
            calc_r = bool(reinf.aantal > 0)
            #show
            #if calc_r ≡ 1
                #hide
                A_tx = max(take(1; reinf.result.top.requiredAsXmm2PerM); take(2; reinf.result.top.requiredAsXmm2PerM))
                A_ty = max(take(1; reinf.result.top.requiredAsYmm2PerM); take(2; reinf.result.top.requiredAsYmm2PerM))
                A_bx = max(take(1; reinf.result.bottom.requiredAsXmm2PerM); take(2; reinf.result.bottom.requiredAsXmm2PerM))
                A_by = max(take(1; reinf.result.bottom.requiredAsYmm2PerM); take(2; reinf.result.bottom.requiredAsYmm2PerM))
                #show
                '<table style="border-collapse:collapse; font-size:0.9em;">
                '<tr style="border-bottom:1.5px solid #6b7280;"><th style="padding:1px 10px; text-align:left;">Layer</th><th style="padding:1px 10px; text-align:right;">required x</th><th style="padding:1px 10px; text-align:right;">provided x</th><th style="padding:1px 10px; text-align:right;">required y</th><th style="padding:1px 10px; text-align:right;">provided y</th></tr>
                '<tr><td style="padding:0 10px;">top (inside)</td><td style="padding:0 10px; text-align:right;">'round(A_tx)'</td><td style="padding:0 10px; text-align:right;">'round(a_sx)'</td><td style="padding:0 10px; text-align:right;">'round(A_ty)'</td><td style="padding:0 10px; text-align:right;">'round(a_sy)'</td></tr>
                '<tr><td style="padding:0 10px;">bottom (water side)</td><td style="padding:0 10px; text-align:right;">'round(A_bx)'</td><td style="padding:0 10px; text-align:right;">'round(a_sx)'</td><td style="padding:0 10px; text-align:right;">'round(A_by)'</td><td style="padding:0 10px; text-align:right;">'round(a_sy)'</td></tr>
                '</table>
                '<i>In mm² per metre, the largest of the centre and the corner. If more is required than provided, choose a thicker bar or a smaller spacing.</i>
                UC_reinf = max(A_tx/a_sx; A_ty/a_sy; A_bx/a_sx; A_by/a_sy)', utilisation of the reinforcement'
            #else
                '<b style="color:#b91c1c">Not calculated yet.</b> The reinforcement follows from the three-layer model of Open FEM Studio and appears here once the answer is in.
            #end if
            #end if
        #else
            '<b style="color:#b91c1c">Not calculated yet.</b> Open FEM Studio calculates the moments in the bottom. That happens in the desktop app of Open CalcSheet Studio; in the browser there is no result here.
        #end if

        # 8. Reinforcement of the walls

        '<i>The water pushes the walls inwards, hardest at the foot. Each wall is fixed to the bottom and to the two walls next to it. So it bends in two directions: vertically from the bottom and horizontally between the corners. In the corners and at the foot the tension is on the water side, in the middle of the wall on the inside.</i>

        #hide
        tan_w = if(GM > 0 m; P*e/(W*GM); 0)
        #show
        d_l = min(T + B/2*abs(tan_w); H) to m', water depth on the low side, with the heel caused by P'
        p_vd = γ_Gd*p_G + γ_Q*p_Q to kN/m^2', design value of the water pressure below the bottom'
        p_w = p_vd*d_l/T to kN/m^2', design value of the water pressure at the foot of the wall; it falls linearly to zero at the waterline'

        #if 4*a_ww ≥ t_w
            '<b style="color:#b91c1c">The two reinforcement meshes do not fit in the wall:</b> inside and outside together 'round(4*a_ww/(1 mm))' mm, the wall is 'round(t_w/(1 mm))' mm. Choose a thinner bar, less cover or a thicker wall.
        #else

        ## 8.1 The model of the hull

        '<i>Bottom and walls as one whole of plates, rigidly connected. The hull is symmetrical, so Open FEM Studio calculates a quarter. The walls get the water pressure of the low side all around, which is on the safe side. The weight of the home stands on the top edge of the walls, which is held vertically there.</i>

        #hide
        // A quarter: x from the centre (0) to the short wall, y from the long wall (0) to the centre, z upwards; all in m, on the centre planes of the plates.
        L_k = (L/(1 m) - t_w/(1 m))/2
        B_k = (B/(1 m) - t_w/(1 m))/2
        z_v = t_b/(2 m)
        H_k = H/(1 m) - z_v
        n_i = min(max(ceil(L_k/0.4); 4); 24)
        n_j = min(max(ceil(B_k/0.4); 4); 24)
        n_k = 10
        n_v = (n_i + 1)*(n_j + 1)
        n_r = n_i + n_j + 1
        n_q = n_i*n_j
        // Node numbers: first the bottom, then per height the long wall (from centre to corner) and the short wall (from corner to centre).
        kn_b(i; j) = j*(n_i + 1) + i + 1
        kn_w(m; k) = if(k ≡ 0; if(m ≤ n_i; m + 1; kn_b(n_i; m - n_i)); n_v + (k - 1)*n_r + m + 1)
        // The mesh is fine at the foot and the corners, where the moments change fastest, and coarser towards the centre.
        x_k(i) = L_k*(1 - (1 - i/n_i)^1.7)
        y_k(j) = B_k*(j/n_j)^1.7
        z_k(k) = H_k*(k/n_k)^1.7
        // Average water pressure on a strip of the wall between two heights above the underside of the hull.
        d_ln = d_l/(1 m)
        nat(z) = max(d_ln - z; 0)
        p_wn = p_w/(1 kN/m^2)
        q_str(k) = p_wn/d_ln*(nat(z_v + z_k(k - 1))^2 - nat(z_v + z_k(k))^2)/(2*(z_k(k) - z_k(k - 1)))
        γ_cn = γ_c/(1 kN/m^3)
        q_b = p_vd/(1 kN/m^2) - γ_Gd*γ_cn*t_b/(1 m)
        g_wn = γ_Gd*γ_cn*t_w/(1 m)
        #show
        @kern hull = solve_open_fem_3d
          analysis = "linear"
          bucklingModes = 0
          schemaVersion = 2
          materials[1].id = 1
          materials[1].name = "concrete"
          materials[1].eMpa = round(E_cm/(1 MPa))
          materials[1].nu = 0.2
          // the nodes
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
          // plate 1 is the bottom, then per strip in height the long wall and after it the short one
          plates[1].id = 1
          plates[1].materialId = 1
          plates[1].thicknessM = t_b/(1 m)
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
          // symmetry at the centre of the bottom and the walls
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
          // the top edge: held vertically under the home, and if chosen also horizontally
          #for m = 0 : n_i + n_j
          supports[n_r + 2*(n_k - 1) + m + 1].nodeId = kn_w(m; n_k)
          supports[n_r + 2*(n_k - 1) + m + 1].ux = if(m ≡ 0; true; if(m ≥ n_i; wall_top ≡ 1; false))
          supports[n_r + 2*(n_k - 1) + m + 1].uy = if(m ≡ n_i + n_j; true; if(m ≤ n_i; wall_top ≡ 1; false))
          supports[n_r + 2*(n_k - 1) + m + 1].uz = true
          supports[n_r + 2*(n_k - 1) + m + 1].rx = m ≡ n_i + n_j
          supports[n_r + 2*(n_k - 1) + m + 1].ry = m ≡ 0
          supports[n_r + 2*(n_k - 1) + m + 1].rz = if(m ≡ 0; true; m ≡ n_i + n_j)
          #loop
        @end

        #hide
        ger_b = bool(max(hull.shellNodes.plateId) ≡ 1 + 2*n_k)
        #show
        #if ger_b ≡ 1
            #hide
            // The results are listed per plate: first the bottom, then the strips of the long and of the short wall, each with two rows of nodes.
            n_lw = 2*n_k*(n_i + 1)
            n_kw = 2*n_k*(n_j + 1)
            b_pl = hull.shellNodes.plateId
            b_mx = hull.shellNodes.mxxKnmPerM
            b_my = hull.shellNodes.myyKnmPerM
            b_mxy = hull.shellNodes.mxyKnmPerM
            b_nx = hull.shellNodes.nxxKnPerM
            b_ny = hull.shellNodes.nyyKnPerM
            b_nxy = hull.shellNodes.nxyKnPerM
            is_l = dotMultiply(larger(b_pl; 1); smaller(b_pl; n_k + 2))
            is_k = larger(b_pl; n_k + 1)*1
            #show
            m_v,l = min(dotMultiply(b_my; is_l))*kN', long wall: vertical moment per metre at the foot; negative is tension on the water side'
            m_h,l = min(dotMultiply(b_mx; is_l))*kN', long wall: horizontal moment per metre at the corner'
            m_v,k = min(dotMultiply(b_my; is_k))*kN', short wall: vertical moment per metre at the foot'
            m_h,k = min(dotMultiply(b_mx; is_k))*kN', short wall: horizontal moment per metre at the corner'

            ## 8.2 The reinforcement

            '<i>At every point of the walls and the bottom the three-layer model gives the required reinforcement from the moments. Tension in the plane of the plate is included; compression is not, which is on the safe side.</i>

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
              inputs.input.configuration.thicknessMm = t_b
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
                '<tr style="border-bottom:1.5px solid #6b7280;"><th style="padding:1px 10px; text-align:left;">Layer</th><th style="padding:1px 10px; text-align:right;">required horizontal (x)</th><th style="padding:1px 10px; text-align:right;">provided</th><th style="padding:1px 10px; text-align:right;">required vertical (y)</th><th style="padding:1px 10px; text-align:right;">provided</th></tr>
                '<tr><td style="padding:0 10px;">long wall, water side</td><td style="padding:0 10px; text-align:right;">'round(A_luh)'</td><td style="padding:0 10px; text-align:right;">'round(a_sh)'</td><td style="padding:0 10px; text-align:right;">'round(A_luv)'</td><td style="padding:0 10px; text-align:right;">'round(a_sv)'</td></tr>
                '<tr><td style="padding:0 10px;">long wall, inside</td><td style="padding:0 10px; text-align:right;">'round(A_lih)'</td><td style="padding:0 10px; text-align:right;">'round(a_sh)'</td><td style="padding:0 10px; text-align:right;">'round(A_liv)'</td><td style="padding:0 10px; text-align:right;">'round(a_sv)'</td></tr>
                '<tr><td style="padding:0 10px;">short wall, water side</td><td style="padding:0 10px; text-align:right;">'round(A_kuh)'</td><td style="padding:0 10px; text-align:right;">'round(a_sh)'</td><td style="padding:0 10px; text-align:right;">'round(A_kuv)'</td><td style="padding:0 10px; text-align:right;">'round(a_sv)'</td></tr>
                '<tr><td style="padding:0 10px;">short wall, inside</td><td style="padding:0 10px; text-align:right;">'round(A_kih)'</td><td style="padding:0 10px; text-align:right;">'round(a_sh)'</td><td style="padding:0 10px; text-align:right;">'round(A_kiv)'</td><td style="padding:0 10px; text-align:right;">'round(a_sv)'</td></tr>
                '<tr><td style="padding:0 10px;">bottom, water side</td><td style="padding:0 10px; text-align:right;">'round(A_buh)'</td><td style="padding:0 10px; text-align:right;">'round(a_sx)'</td><td style="padding:0 10px; text-align:right;">'round(A_buv)'</td><td style="padding:0 10px; text-align:right;">'round(a_sy)'</td></tr>
                '<tr><td style="padding:0 10px;">bottom, inside</td><td style="padding:0 10px; text-align:right;">'round(A_bih)'</td><td style="padding:0 10px; text-align:right;">'round(a_sx)'</td><td style="padding:0 10px; text-align:right;">'round(A_biv)'</td><td style="padding:0 10px; text-align:right;">'round(a_sy)'</td></tr>
                '</table>
                '<i>In mm² per metre, the largest of all points of that part. The bottom is listed once more, now fixed to the walls: along the edge the tension is then on the water side. In the centre the simply supported bottom of chapter 7 governs.</i>
                UC_wall = max(A_luh/a_sh; A_luv/a_sv; A_lih/a_sh; A_liv/a_sv; A_kuh/a_sh; A_kuv/a_sv; A_kih/a_sh; A_kiv/a_sv)', utilisation of the reinforcement of the walls'
                UC_edge = max(A_buh/a_sx; A_buv/a_sy; A_bih/a_sx; A_biv/a_sy)', utilisation of the reinforcement of the bottom, fixed to the walls'

                ## 8.3 Shear in the wall

                '<i>Without stirrups the concrete has to carry the shear force alone (NEN-EN 1992-1-1, 6.2.2). Calculated on the safe side: all water pressure on a strip of one metre goes to the bottom, nothing to the corners.</i>

                V_Ed = p_w*d_l/2 to kN/m', shear force at the foot of the wall'
                #hide
                d_w = t_w - c_nom - ø_h - ø_v/2
                k_w = min(1 + sqrt(200 mm/d_w); 2)
                ρ_l = min(a_sv/(1000*d_w/(1 mm)); 0.02)
                f_n = f_ck/(1 N/mm^2)
                #show
                d_w', effective depth of the vertical bars'
                v_Rdc = max(0.12*k_w*(100*ρ_l*f_n)^(1/3); 0.035*k_w^1.5*sqrt(f_n))*N/mm^2', shear stress the concrete can take'
                V_Rdc = v_Rdc*d_w to kN/m', resistance'
                UC_V = V_Ed/V_Rdc', utilisation in shear'
                '<i>Not checked in this sheet: the crack width and the watertightness, the anchorage of the bars in the corners, openings, and impact by boats or ice.</i>
            #else
                '<b style="color:#b91c1c">Not calculated yet.</b> The reinforcement of the walls follows from the three-layer model of Open FEM Studio and appears here once the answer is in.
            #end if
        #else
            '<b style="color:#b91c1c">Not calculated yet.</b> Open FEM Studio calculates the moments in the walls. That happens in the desktop app of Open CalcSheet Studio; in the browser there is no result here.
        #end if
        #end if

        #if transport ≡ 1

        # 9. Transport with the pusher tug

        '<i>A pusher tug brings the hull to its place by water. The sheet covers two situations: the empty hull, and the hull with the home on it, without furniture and occupants. A bottom without walls does not float: concrete is heavier than water. For the water it makes no difference whether the hull moves or the water flows; the two speeds add up.</i>

        ## 9.1 The force of the water

        v = v_t + v_s to m/s', speed of the water past the hull'
        p_st = 1/2*ρ_w*v^2 to kN/m^2', stagnation pressure'
        k_wa = 1.44', shape factor for a rectangle (EN 1991-1-6, 4.9)'
        p_v = k_wa*p_st to kN/m^2', pressure of the flow on the front wall'
        h_st = v^2/(2*9.81 m/s^2) to m', height the water builds up in front of the hull'

        '<b>Empty</b>
        W_l = G_hull', weight: the hull only'
        T_l = W_l/(γ_w*L*B) to m', draught'
        F_l = p_v*B*T_l to kN', resistance of the water: ½ · k · ρ · T · B · v² (EN 1991-1-6, 4.1)'

        '<b>With the home</b>
        W_m = G_hull + G_h', weight: the hull and the home'
        T_m = W_m/(γ_w*L*B) to m', draught'
        F_m = p_v*B*T_m to kN', resistance of the water'

        #hide
        // Langsscheepse stabiliteit: de duwkracht grijpt hoger aan dan de weerstand, dus de boeg duikt.
        KG_l = z_hull
        KG_m = (G_hull*z_hull + G_h*z_h)/W_m to m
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
        '<tr style="border-bottom:1.5px solid #6b7280;"><th style="padding:1px 10px; text-align:left;">At 'round(v/(1 km/h); 1)' km/h</th><th style="padding:1px 10px; text-align:right;">empty</th><th style="padding:1px 10px; text-align:right;">with the home</th></tr>
        '<tr><td style="padding:0 10px;">draught [m]</td><td style="padding:0 10px; text-align:right;">'nl2(T_l/(1 m))'</td><td style="padding:0 10px; text-align:right;">'nl2(T_m/(1 m))'</td></tr>
        '<tr><td style="padding:0 10px;">resistance, so the pushing force at constant speed [kN]</td><td style="padding:0 10px; text-align:right;">'round(F_l/(1 kN); 1)'</td><td style="padding:0 10px; text-align:right;">'round(F_m/(1 kN); 1)'</td></tr>
        '<tr><td style="padding:0 10px;">pushing force with the factor [kN]</td><td style="padding:0 10px; text-align:right;">'round(k_d*F_l/(1 kN); 1)'</td><td style="padding:0 10px; text-align:right;">'round(k_d*F_m/(1 kN); 1)'</td></tr>
        '<tr><td style="padding:0 10px;">power to push the hull, F · v [kW]</td><td style="padding:0 10px; text-align:right;">'round(F_l/(1 kN)*v/(1 m/s))'</td><td style="padding:0 10px; text-align:right;">'round(F_m/(1 kN)*v/(1 m/s))'</td></tr>
        '<tr><td style="padding:0 10px;">bow dips from the pushing force [m]</td><td style="padding:0 10px; text-align:right;">'nl2(d_bl/(1 m))'</td><td style="padding:0 10px; text-align:right;">'nl2(d_bm/(1 m))'</td></tr>
        '<tr><td style="padding:0 10px;">freeboard at the bow, above the raised water [m]</td><td style="padding:0 10px; text-align:right;">'nl2(f_bl/(1 m))'</td><td style="padding:0 10px; text-align:right;">'nl2(f_bm/(1 m))'</td></tr>
        '<tr><td style="padding:0 10px;">metacentric height GM, across [m]</td><td style="padding:0 10px; text-align:right;">'nl2(GM_l/(1 m))'</td><td style="padding:0 10px; text-align:right;">'nl2(GM_m/(1 m))'</td></tr>
        '</table>
        '<i>The shape factor from the standard is for flow past a fixed block. Friction along the sides and the bottom, wind, and shallow or narrow water are not included separately. In a narrow canal the resistance is higher.</i>
        #if min(f_bl; f_bm) ≤ 0 m
            '<b style="color:#b91c1c">Water comes over the rim at the bow</b> if nothing sticks up above the hull. Sail slower than about 'round(v_max; 1)' km/h, or put a bulkhead on the bow.
        #end if
        #if min(GM_l; GM_m) ≤ 0 m
            '<b style="color:#b91c1c">GM is not positive: the hull capsizes during transport.</b>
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
        '  <text x="93" y="'y_w + 8'" text-anchor="middle" style="fill:#ffffff">pusher tug</text>
        '  <rect x="'x_a'" y="'y_r'" width="'n_L*s_t'" height="'n_H*s_t'" style="fill:#d6d3d1; stroke:#57534e; stroke-width:1"/>
        '  <rect x="'x_a + max(t_w/(1 m)*s_t; 2)'" y="'y_r'" width="'n_L*s_t - 2*max(t_w/(1 m)*s_t; 2)'" height="'n_H*s_t - max(t_b/(1 m)*s_t; 2)'" style="fill:#f5f5f4; stroke:#a8a29e; stroke-width:0.6"/>
        #if i ≡ 2
        '  <path d="M'x_a + 0.06*n_L*s_t' 'y_r'v-34h'0.88*n_L*s_t'v34z" style="fill:#fef3c7; stroke:#92400e; stroke-width:1"/>
        '  <text x="'(x_a + x_b)/2'" y="'y_r - 13'" text-anchor="middle" style="fill:#92400e">home</text>
        #end if
        '  <path d="M'x_a + 4' 'y_d'h44m-8 -5 8 5 -8 5" style="stroke:#047857; stroke-width:2.4; fill:none"/>
        '  <text x="'x_a + 54'" y="'y_d + 4'" style="fill:#047857">push</text>
        '  <path d="M'x_b + 52' 'y_f'H'x_b + 4'm8 -5 -8 5 8 5" style="stroke:#b91c1c; stroke-width:2.4; fill:none"/>
        '  <text x="'x_b + 57'" y="'y_f + 4'" style="fill:#b91c1c">F = 'round(F_t)' kN</text>
        '  <path d="M570 'y_o + 9'h-60m7 -4 -7 4 7 4M500 'y_o + 9'h-60m7 -4 -7 4 7 4" style="stroke:#0369a1; stroke-width:1.2; fill:none"/>
        '  <text x="570" y="'y_o + 23'" text-anchor="end" style="fill:#0369a1">water past the hull 'round(v/(1 km/h); 1)' km/h</text>
        '  <path d="M'x_a + 110' 'y_w'V'y_o'm-4 0h8M'x_a + 106' 'y_w'h8" style="stroke:#b45309; stroke-width:1; fill:none"/>
        '  <text x="'x_a + 118'" y="'y_f + 4'" style="fill:#b45309">T = 'nl2(d_t)' m</text>
        #if i ≡ 1
        '  <text x="8" y="16" style="fill:#1e293b; font-weight:bold; font-size:12px;">Empty during transport</text>
        #else
        '  <text x="8" y="16" style="fill:#1e293b; font-weight:bold; font-size:12px;">With the home on it</text>
        #end if
        '</svg>
        #loop
        '<i>The pusher tug stands against the rear wall and pushes on two pads. The water pushes back on the front wall and builds up there. The tug is not to scale.</i>

        ## 9.2 The reinforcement during transport

        #hide
        blok_ok = bool(b_d > 0 m)*bool(h_d > 0 m)*bool(a_d ≥ b_d)*bool(a_d + b_d ≤ B - 2*t_w)*bool(z_d - h_d/2 ≥ t_b)*bool(z_d + h_d/2 ≤ H)
        #show
        #if blok_ok ≡ 0
            '<b style="color:#b91c1c">The push pads fall outside the rear wall or overlap.</b> Change the height, the distance or the size of the pads.
        #else if 4*a_ww ≥ t_w
            '<b style="color:#b91c1c">The reinforcement does not fit in the wall; see chapter 8.</b>
        #else if 4*a_w ≥ t_b
            '<b style="color:#b91c1c">The reinforcement does not fit in the bottom; see chapter 7.</b>
        #else

        '<i>Open FEM Studio calculates the whole hull for both situations, floating on the water. All walls carry the water pressure of that draught. On the front wall the pressure of the flow is added, also on the raised water. The two push pads press on the rear wall. The top edge is free: the stiffness of the home is not counted.</i>

        F_dl = γ_Q*k_d*F_l to kN', design value of the pushing force, empty'
        F_dm = γ_Q*k_d*F_m to kN', design value of the pushing force, with the home'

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
        z_h0 = t_b/(2 m)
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
        g_t = γ_Gd*γ_c/(1 kN/m^3)*t_w/(1 m)
        o_t = 2*(L_c + 2*B_c)
        G_n(s) = s*γ_Gd*G_h/(1 kN)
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
          materials[1].name = "concrete"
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
          plates[s*P_s + 1].thicknessM = t_b/(1 m)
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
              inputs.input.configuration.thicknessMm = t_b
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
                '<tr style="border-bottom:1.5px solid #6b7280;"><th style="padding:1px 10px; text-align:left;">Utilisation of the reinforcement</th><th style="padding:1px 10px; text-align:right;">empty</th><th style="padding:1px 10px; text-align:right;">with the home</th></tr>
                '<tr><td style="padding:0 10px;">rear wall, at the push pads</td><td style="padding:0 10px; text-align:right;">'nl2(U_al)'</td><td style="padding:0 10px; text-align:right;">'nl2(U_am)'</td></tr>
                '<tr><td style="padding:0 10px;">front wall, facing the flow</td><td style="padding:0 10px; text-align:right;">'nl2(U_vl)'</td><td style="padding:0 10px; text-align:right;">'nl2(U_vm)'</td></tr>
                '<tr><td style="padding:0 10px;">side walls</td><td style="padding:0 10px; text-align:right;">'nl2(U_zl)'</td><td style="padding:0 10px; text-align:right;">'nl2(U_zm)'</td></tr>
                '<tr><td style="padding:0 10px;">bottom</td><td style="padding:0 10px; text-align:right;">'nl2(U_bl)'</td><td style="padding:0 10px; text-align:right;">'nl2(U_bm)'</td></tr>
                '</table>
                UC_tr,l = max(U_al; U_vl; U_zl; U_bl)', utilisation of the reinforcement, empty'
                UC_tr,m = max(U_am; U_vm; U_zm; U_bm)', utilisation of the reinforcement, with the home'
                '<i>Close to the push pads the result depends somewhat on how fine the mesh is: a mesh with about four times as many nodes gives 5% more there in the example. Leave room for that.</i>
            #else
                '<b style="color:#b91c1c">Not calculated yet.</b> The reinforcement follows from the three-layer model of Open FEM Studio and appears here once the answer is in.
            #end if
        #else
            '<b style="color:#b91c1c">Not calculated yet.</b> Open FEM Studio calculates the moments during transport. That happens in the desktop app of Open CalcSheet Studio; in the browser there is no result here.
        #end if

        ## 9.3 Shear and punching in the walls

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
        '<i>The front wall: all pressure on a strip of one metre goes to the bottom, on the safe side. The rear wall: a push pad can punch through the wall (EN 1992-1-1, 6.4).</i>
        V_v = γ_Gd*γ_w*T_x^2/2 + γ_Q*(p_v*T_x + p_v*h_v - γ_w*h_v^2/2) to kN/m', shear force at the foot of the front wall, at the largest draught: still water, flow and raised water'
        V_c = v_c1*d_t1 to kN/m', resistance (6.2.2)'
        UC_V,tr = V_v/V_c', utilisation in shear of the front wall'
        #if blok_ok ≡ 1
        V_p = max(F_dl; F_dm)/2 to kN', design value per push pad'
        #if aan_rand ≡ 1
            β = 1.4', factor for a load at the edge (6.4.3)'
            u_1 = min(u_r; u_v) to mm', perimeter at 2d around the pad, up to the top edge'
        #else
            β = 1.15', factor for a load inside the slab (6.4.3)'
            u_1 = u_v to mm', perimeter at 2d around the pad'
        #end if
        v_Ed = β*V_p/(u_1*d_t1) to N/mm^2', shear stress on that perimeter'
        v_Rd = v_c2 to N/mm^2', shear stress the concrete can take (6.4.4)'
        UC_pons = v_Ed/v_Rd', utilisation in punching at a push pad'
        #end if
        '<i>Not checked for the transport: waves, collision, towing on bollards, lifting, and sailing through narrow or shallow water.</i>

        #end if
        #end if
    #end if

#else
    '<b style="color:#b91c1c">Check the input: all dimensions must be greater than zero, the two walls narrower than the hull and the bottom thinner than the hull is high.</b>
#end if
`;
