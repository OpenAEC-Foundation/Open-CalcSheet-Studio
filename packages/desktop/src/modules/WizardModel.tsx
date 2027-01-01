/**
 * Het 3D-beeld in de wizard, naast de vragen: het parametrische model van het onderdeel
 * (docs/parametrisch-model.md), of anders het 3D-beeld uit het blad zelf. Het volgt wat je invult.
 */
import { useMemo } from "react";
import type { DrieDScene, EvaluatedNode } from "@ifc-calc/core";
import { rekenBladNu } from "../components/calc/bladUitkomstenNu";
import { ModelBeeld } from "../components/calc/ProjectModelVenster";
import { isModelBlad } from "../model/useRekenModellen";
import { onder } from "../store/bladBoom";
import { useProjectStore, type Exemplaar } from "../store/projectStore";

const HEEFT_3D = /^@3d\s*$/im;

/** Het blad met het beeld van dit onderdeel: het modelblad eronder, of het blad zelf. */
function beeldBlad(exemplaren: readonly Exemplaar[], id: string): Exemplaar | undefined {
  const top = exemplaren.find((e) => e.id === id);
  if (!top) return undefined;
  return onder(exemplaren, top).find(isModelBlad) ?? (HEEFT_3D.test(top.source) ? top : undefined);
}

export const heeftBeeld = (exemplaren: readonly Exemplaar[], id: string) => !!beeldBlad(exemplaren, id);

function sceneUit(nodes: readonly EvaluatedNode[]): DrieDScene | null {
  for (const n of nodes) {
    if (n.type === "3d" && n.scene.elementen.length) return n.scene;
    const kinderen = (n as { children?: EvaluatedNode[] }).children;
    const s = kinderen && sceneUit(kinderen);
    if (s) return s;
  }
  return null;
}

function Beeld({ id, naam, kop }: { id: string; naam: string; kop: boolean }) {
  const exemplaren = useProjectStore((s) => s.exemplaren);
  const gegevens = useProjectStore((s) => s.gegevens);
  const belastingen = useProjectStore((s) => s.rapport.belastingen);
  const scene = useMemo(() => {
    const blad = beeldBlad(exemplaren, id);
    try {
      return blad ? sceneUit(rekenBladNu(blad, exemplaren, gegevens, belastingen)) : null;
    } catch {
      return null;
    }
  }, [exemplaren, gegevens, belastingen, id]);
  return (
    <figure data-beeld={id}>
      {kop && <figcaption>{naam}</figcaption>}
      {scene ? <ModelBeeld scene={scene} /> : <p>—</p>}
    </figure>
  );
}

export default function WizardModel({ bladen }: { bladen: readonly { id: string; naam: string }[] }) {
  return <aside className="wizard-model">{bladen.map((b) => <Beeld key={b.id} id={b.id} naam={b.naam} kop={bladen.length > 1} />)}</aside>;
}
