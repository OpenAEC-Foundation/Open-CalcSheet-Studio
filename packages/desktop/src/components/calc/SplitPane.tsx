import { Group, Panel, Separator } from "react-resizable-panels";
import "./SplitPane.css";

export default function SplitPane({
  left,
  midden,
  right,
}: {
  left: React.ReactNode;
  /** Een derde vlak tussen links en rechts. */
  midden?: React.ReactNode;
  right: React.ReactNode;
}) {
  const deel = midden ? 100 / 3 : 50;
  return (
    <Group orientation="horizontal" className="split-pane">
      <Panel defaultSize={deel} minSize={20}>
        {left}
      </Panel>
      <Separator className="split-pane-handle" />
      {midden && (
        <>
          <Panel defaultSize={deel} minSize={20}>
            {midden}
          </Panel>
          <Separator className="split-pane-handle" />
        </>
      )}
      <Panel defaultSize={deel} minSize={20}>
        {right}
      </Panel>
    </Group>
  );
}
