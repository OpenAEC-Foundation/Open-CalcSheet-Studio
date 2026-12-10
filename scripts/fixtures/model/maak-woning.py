"""Schrijft woning.ifc: een kleine woning van twee bouwlagen, voor de aanzichten uit het model.

Maten in m. Plattegrond 10 x 5 m binnenwerks, buitenwanden 0,3 m, bouwlagen op 0 en 2,8 m.
Begane grond: woonkamer (x 0..7) en hal (x 7..10), met twee ramen en een voordeur in de
voorgevel (y = 0) en een tafel. Verdieping: drie kamers, binnenwanden op x = 4 en x = 7.
Stramien: A, B, C op x = 0, 7, 10 en 1, 2 op y = 0, 5. Elke kamer is ook een ruimte (IfcSpace).

Draaien:  python scripts/fixtures/model/maak-woning.py
"""
import io
import os

regels = []
nr = [0]
gid = [0]


def n(tekst):
    nr[0] += 1
    regels.append('#%d=%s;' % (nr[0], tekst))
    return nr[0]


def g():
    gid[0] += 1
    return "'0WONING%015d'" % gid[0]


def f(x):
    return ('%.3f' % x).rstrip('0') if '.' in ('%.3f' % x) else '%.3f' % x


n("IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)")
n("IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)")
n("IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)")
eenheden = n("IFCUNITASSIGNMENT((#1,#2,#3))")
nul = n("IFCCARTESIANPOINT((0.,0.,0.))")
z = n("IFCDIRECTION((0.,0.,1.))")
x = n("IFCDIRECTION((1.,0.,0.))")
as0 = n("IFCAXIS2PLACEMENT3D(#%d,#%d,#%d)" % (nul, z, x))
ctx = n("IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-5,#%d,$)" % as0)
body = n("IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,#%d,$,.MODEL_VIEW.,$)" % ctx)
project = n("IFCPROJECT(%s,$,'Woning',$,$,$,$,(#%d),#%d)" % (g(), ctx, eenheden))
pl_site = n("IFCLOCALPLACEMENT($,#%d)" % as0)
site = n("IFCSITE(%s,$,'Terrein',$,$,#%d,$,$,.ELEMENT.,$,$,$,$,$)" % (g(), pl_site))
pl_geb = n("IFCLOCALPLACEMENT(#%d,#%d)" % (pl_site, as0))
gebouw = n("IFCBUILDING(%s,$,'Woning',$,$,#%d,$,$,.ELEMENT.,$,$,$)" % (g(), pl_geb))
n("IFCRELAGGREGATES(%s,$,$,$,#%d,(#%d))" % (g(), project, site))
n("IFCRELAGGREGATES(%s,$,$,$,#%d,(#%d))" % (g(), site, gebouw))


def bouwlaag(naam, peil):
    p = n("IFCCARTESIANPOINT((0.,0.,%s))" % f(peil))
    a = n("IFCAXIS2PLACEMENT3D(#%d,#%d,#%d)" % (p, z, x))
    pl = n("IFCLOCALPLACEMENT(#%d,#%d)" % (pl_geb, a))
    return pl, n("IFCBUILDINGSTOREY(%s,$,'%s',$,$,#%d,$,$,.ELEMENT.,%s)" % (g(), naam, pl, f(peil)))


def blok(klasse, naam, pl_laag, x0, y0, z0, dx, dy, dz, staart):
    """Een rechthoekig blok met zijn hoek op (x0, y0, z0) ten opzichte van de bouwlaag."""
    p = n("IFCCARTESIANPOINT((%s,%s,%s))" % (f(x0), f(y0), f(z0)))
    a = n("IFCAXIS2PLACEMENT3D(#%d,$,$)" % p)
    pl = n("IFCLOCALPLACEMENT(#%d,#%d)" % (pl_laag, a))
    p2 = n("IFCCARTESIANPOINT((0.,0.))")
    a2 = n("IFCAXIS2PLACEMENT2D(#%d,$)" % p2)
    prof = n("IFCRECTANGLEPROFILEDEF(.AREA.,$,#%d,%s,%s)" % (a2, f(dx), f(dy)))
    mid = n("IFCCARTESIANPOINT((%s,%s,0.))" % (f(dx / 2), f(dy / 2)))
    a3 = n("IFCAXIS2PLACEMENT3D(#%d,$,$)" % mid)
    vorm = n("IFCEXTRUDEDAREASOLID(#%d,#%d,#%d,%s)" % (prof, a3, z, f(dz)))
    rep = n("IFCSHAPEREPRESENTATION(#%d,'Body','SweptSolid',(#%d))" % (body, vorm))
    shape = n("IFCPRODUCTDEFINITIONSHAPE($,$,(#%d))" % rep)
    return n("%s(%s,$,'%s',$,$,#%d,#%d,$%s)" % (klasse, g(), naam, pl, shape, staart))


B, D, H, W = 10.0, 5.0, 2.6, 0.3
lagen = []
for naam, peil, binnen in (("00 begane grond", 0.0, [7.0]), ("01 verdieping", 2.8, [4.0, 7.0])):
    pl, laag = bouwlaag(naam, peil)
    delen = [blok("IFCSLAB", "Vloer", pl, -W, -W, -0.2, B + 2 * W, D + 2 * W, 0.2, ",.FLOOR.")]
    delen.append(blok("IFCWALL", "Voorgevel", pl, -W, -W, 0, B + 2 * W, W, H, ",$"))
    delen.append(blok("IFCWALL", "Achtergevel", pl, -W, D, 0, B + 2 * W, W, H, ",$"))
    delen.append(blok("IFCWALL", "Linkergevel", pl, -W, 0, 0, W, D, H, ",$"))
    delen.append(blok("IFCWALL", "Rechtergevel", pl, B, 0, 0, W, D, H, ",$"))
    for xb in binnen:
        delen.append(blok("IFCWALL", "Binnenwand", pl, xb - 0.05, 0, 0, 0.1, D, H, ",$"))
    if peil == 0:
        delen.append(blok("IFCWINDOW", "Raam woonkamer", pl, 2.3, -0.2, 0.9, 2.4, 0.1, 1.5, ",1.5,2.4,.WINDOW.,.NOTDEFINED.,$"))
        delen.append(blok("IFCDOOR", "Voordeur", pl, 8.0, -0.2, 0, 1.0, 0.1, 2.3, ",2.3,1.,.DOOR.,.NOTDEFINED.,$"))
        delen.append(blok("IFCFURNITURE", "Tafel", pl, 2.5, 2.0, 0, 1.8, 0.9, 0.75, ",$"))
    else:
        delen.append(blok("IFCWINDOW", "Raam slaapkamer 1", pl, 1.0, -0.2, 0.9, 1.8, 0.1, 1.5, ",1.5,1.8,.WINDOW.,.NOTDEFINED.,$"))
        delen.append(blok("IFCWINDOW", "Raam slaapkamer 2", pl, 4.6, -0.2, 0.9, 1.8, 0.1, 1.5, ",1.5,1.8,.WINDOW.,.NOTDEFINED.,$"))
    n("IFCRELCONTAINEDINSPATIALSTRUCTURE(%s,$,$,$,(%s),#%d)" % (g(), ','.join('#%d' % d for d in delen), laag))
    # De ruimten: van wand tot wand, zo hoog als de bouwlaag vrij is.
    randen = [0.0] + binnen + [B]
    namen = ["Woonkamer", "Hal"] if peil == 0 else ["Slaapkamer 1", "Slaapkamer 2", "Badkamer"]
    ruimten = []
    for k, naam in enumerate(namen):
        x0 = randen[k] + (0.05 if k > 0 else 0)
        x1 = randen[k + 1] - (0.05 if k + 1 < len(randen) - 1 else 0)
        ruimten.append(blok("IFCSPACE", naam, pl, x0, 0, 0, x1 - x0, D, H, ",'%s',.ELEMENT.,.INTERNAL.,$" % naam))
    n("IFCRELAGGREGATES(%s,$,$,$,#%d,(%s))" % (g(), laag, ','.join('#%d' % r for r in ruimten)))
    lagen.append(laag)
n("IFCRELAGGREGATES(%s,$,$,$,#%d,(%s))" % (g(), gebouw, ','.join('#%d' % l for l in lagen)))


def as_(naam, x0, y0, x1, y1):
    a = n("IFCCARTESIANPOINT((%s,%s))" % (f(x0), f(y0)))
    b = n("IFCCARTESIANPOINT((%s,%s))" % (f(x1), f(y1)))
    lijn = n("IFCPOLYLINE((#%d,#%d))" % (a, b))
    return n("IFCGRIDAXIS('%s',#%d,.T.)" % (naam, lijn))


pl_grid = n("IFCLOCALPLACEMENT(#%d,#%d)" % (pl_site, as0))
u = [as_(naam, xx, -1.5, xx, D + 1.5) for naam, xx in (("A", 0.0), ("B", 7.0), ("C", 10.0))]
v = [as_(naam, -1.5, yy, B + 1.5, yy) for naam, yy in (("1", 0.0), ("2", 5.0))]
n("IFCGRID(%s,$,'Stramien',$,$,#%d,$,(%s),(%s),$,$)" % (g(), pl_grid, ','.join('#%d' % a for a in u), ','.join('#%d' % a for a in v)))

kop = ["ISO-10303-21;", "HEADER;", "FILE_DESCRIPTION(('ViewDefinition [ReferenceView_V1.2]'),'2;1');",
       "FILE_NAME('woning.ifc','2026-12-09T00:00:00',(''),(''),'','','');", "FILE_SCHEMA(('IFC4'));", "ENDSEC;", "DATA;",
       "/* Proefwoning voor de aanzichten uit het model; gemaakt door maak-woning.py. Maten in m. */"]
uit = '\n'.join(kop + regels + ["ENDSEC;", "END-ISO-10303-21;"]) + '\n'
io.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'woning.ifc'), 'w', encoding='utf-8', newline='\n').write(uit)
print(len(regels), 'regels')
