//! Open Geotechniek Studio, live in CalcSheet: een rekenblad leest een berekening uit de
//! Geotechniek Studio die open staat (`rekenen/geoStudio.ts`).
//!
//! Geotechniek Studio heeft zijn live server achter de vlag `--mcp-studio`: een klein
//! proces dat de vraag doorgeeft aan het venster dat open staat. Staat er geen venster
//! open, dan zegt dat proces dat. Elke aanroep start het opnieuw: het is klein, en zo
//! volgt het een Geotechniek Studio die intussen opnieuw gestart is.
//!
//! Alleen lezen: de vijf tools in `GEO_TOOLS`. Een rekenblad kan in Geotechniek Studio
//! niets openen, wijzigen, opslaan of exporteren. Dezelfde lijst staat in de rekenkern
//! (`GEO_TOOLS` in packages/core/src/toetsBlok.ts); scripts/check-geo-koppeling.mjs
//! vergelijkt ze.
//!
//! Waar het programma staat: `OCSS_GEO_STUDIO`, anders de geïnstalleerde app.

use std::path::PathBuf;

use serde_json::{json, Value};

use ocss_fem_brug::{argumenten_toegestaan, toolresultaat, Proces, TIJD_AANROEP};

pub const GEO_TOOLS: [&str; 5] =
    ["studio_get_state", "studio_get_calculation", "studio_get_capacity_table", "studio_get_foundation_advice", "studio_get_cpt"];

const PROGRAMMA: &str = if cfg!(windows) { "open-geo-studio.exe" } else { "open-geo-studio" };

fn vind_programma() -> Result<PathBuf, String> {
    if let Some(pad) = std::env::var_os("OCSS_GEO_STUDIO").map(PathBuf::from) {
        return if pad.is_file() {
            Ok(pad)
        } else {
            Err(format!("OCSS_GEO_STUDIO wijst naar {}, maar daar staat geen bestand.", pad.display()))
        };
    }
    let mut paden: Vec<PathBuf> = Vec::new();
    #[cfg(windows)]
    {
        for var in ["ProgramFiles", "LOCALAPPDATA"] {
            if let Some(basis) = std::env::var_os(var) {
                paden.push(PathBuf::from(basis).join("Open Geotechniek Studio").join(PROGRAMMA));
            }
        }
    }
    #[cfg(target_os = "macos")]
    paden.push(PathBuf::from("/Applications/Open Geotechniek Studio.app/Contents/MacOS").join(PROGRAMMA));
    #[cfg(target_os = "linux")]
    paden.push(PathBuf::from("/usr/bin").join(PROGRAMMA));
    paden
        .into_iter()
        .find(|p| p.is_file())
        .ok_or_else(|| "Open Geotechniek Studio is niet geïnstalleerd op deze computer.".to_owned())
}

/// In de meldingen van de brug staat de naam van het andere rekenprogramma.
fn eigen_naam(melding: String) -> String {
    melding.replace("FEM Studio", "Open Geotechniek Studio")
}

/// Eén leesvraag aan de Geotechniek Studio die open staat. Een fout is `{melding}`.
#[tauri::command]
pub async fn geo_studio_aanroep(tool: String, argumenten: Value) -> Result<Value, Value> {
    tauri::async_runtime::spawn_blocking(move || {
        if !GEO_TOOLS.contains(&tool.as_str()) {
            return Err(json!({ "melding": format!("De tool \"{tool}\" van Open Geotechniek Studio is in CalcSheet niet toegestaan.") }));
        }
        if !argumenten_toegestaan(&argumenten) {
            return Err(json!({ "melding": "Een rekenblad geeft Open Geotechniek Studio geen pad naar een bestand." }));
        }
        let pad = vind_programma().map_err(|m| json!({ "melding": m }))?;
        let proces = Proces::start_met(&pad, &["--mcp-studio"]).map_err(|m| json!({ "melding": eigen_naam(m) }))?;
        let resultaat = proces
            .roep("tools/call", json!({ "name": tool, "arguments": argumenten }), TIJD_AANROEP)
            .map_err(|m| json!({ "melding": eigen_naam(m) }))?;
        toolresultaat(resultaat).map_err(|fout| match fout.get("melding").and_then(Value::as_str) {
            Some(m) => json!({ "melding": eigen_naam(m.to_owned()) }),
            None => fout,
        })
    })
    .await
    .map_err(|e| json!({ "melding": e.to_string() }))?
}
