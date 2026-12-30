/**
 * De iconen van de energieschermen, uit de B2-sprites van deze app (components/Icoon.tsx).
 * De namen volgen de schermen die uit de losse energie-app komen, zodat die ongewijzigd
 * `<Layers size={14} />` kunnen schrijven; een pijltje of plusteken is een gewoon teken.
 */
import type { CSSProperties } from "react";
import { sprite, type Sprite } from "../components/ribbon/calcIcons";

interface IcoonProps {
  size?: number;
  className?: string;
}

function sprietIcoon(id: string, uit: Sprite = "standard") {
  return function SpriteIcoon({ size = 16, className }: IcoonProps) {
    const maat = size > 16 ? 24 : 16;
    return (
      <svg className={`oa-icon${className ? ` ${className}` : ""}`} width={size} height={size} aria-hidden="true">
        <use href={`${sprite(uit)}#i${maat}-${id}`} />
      </svg>
    );
  };
}

function teken(tekst: string) {
  return function TekenIcoon({ size = 16, className }: IcoonProps) {
    const stijl: CSSProperties = { display: "inline-flex", width: size, justifyContent: "center", fontSize: Math.max(10, size * 0.85), lineHeight: 1 };
    return <span className={className} style={stijl} aria-hidden="true">{tekst}</span>;
  };
}

export const ChevronRight = teken("▸");
export const ChevronDown = teken("▾");
export const ChevronUp = teken("▴");
export const Plus = teken("+");
export const GripVertical = teken("⋮");
export const Layers = sprietIcoon("assistant.floorplan", "calculations");
export const Square = sprietIcoon("draw.rectangle");
export const PanelTop = sprietIcoon("window.restore");
export const Thermometer = sprietIcoon("ventilation.supply", "calculations");
export const Wind = sprietIcoon("ventilation.balanced", "calculations");
export const Snowflake = sprietIcoon("ventilation.extract", "calculations");
export const Droplets = sprietIcoon("draw.circle");
export const Zap = sprietIcoon("data.apply", "calculations");
export const SunMedium = sprietIcoon("status.info");
export const Building2 = sprietIcoon("project.folder");
export const Grid3X3 = sprietIcoon("data.table");
export const PanelLeftClose = sprietIcoon("panel.left");
export const PanelRightClose = sprietIcoon("panel.right");
export const Trash2 = sprietIcoon("edit.delete", "calculations");
export const Copy = sprietIcoon("edit.copy");
export const Check = sprietIcoon("status.success");
