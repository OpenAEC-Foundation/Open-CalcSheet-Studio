//! Een projectbestand opslaan zonder kwijt te raken wat een ander erin zette.
//!
//! De crate `openaec-file` (openaec/crates, uit de OpenAEC Blueprint) schrijft alleen wat de
//! gebruiker wijzigde in het bestand zoals het nu op schijf staat. Wat een ander programma of een
//! collega er intussen in opsloeg, blijft staan; wijzigden beide dezelfde plek, dan wordt er niets
//! geschreven. De vorige versie van het bestand gaat naar de reservekopieën van OpenAEC.
use openaec_file::{Opened, Saved};
use serde::Serialize;
use std::path::PathBuf;
use tauri::Manager;

/// Attributen waarvan elk veld op zichzelf iets zegt: twee mensen kunnen er elk een wijzigen.
const LOS: &[&str] = &["openaec::project::metadata"];

/// Waarom er niets is opgeslagen.
#[derive(Serialize)]
pub struct Geweigerd {
    melding: String,
    /// Een ander wijzigde intussen dezelfde plek.
    botsing: bool,
}

/// Schrijft `ours` naar `pad`. `geopend` is het bestand waar het project uit kwam, als dat er is.
#[tauri::command(async)]
pub fn ifcx_bewaar(app: tauri::AppHandle, pad: String, geopend: Option<Opened>, ours: String, overschrijf: bool) -> Result<Saved, Geweigerd> {
    let uit = openaec_file::save(&PathBuf::from(pad), geopend.as_ref(), ours, LOS, overschrijf)
        .map_err(|e| Geweigerd { melding: e.why, botsing: e.clash })?;
    onthoud(&app, Some(&uit.opened));
    Ok(uit)
}

/// Waar staat hoe het open bestand was bij het openen, voor na een herstart van de app.
fn geheugen(app: &tauri::AppHandle) -> Option<PathBuf> {
    app.path().app_local_data_dir().ok().map(|map| map.join("geopend-bestand.json"))
}

/// Lukt het onthouden niet, dan mag er ook niets ouds blijven staan: dan schrijft de app na een
/// herstart het hele document, zoals zonder geheugen.
fn onthoud(app: &tauri::AppHandle, geopend: Option<&Opened>) {
    let Some(pad) = geheugen(app) else { return };
    let gelukt = geopend.is_some_and(|g| {
        let nieuw = pad.with_extension("nieuw");
        pad.parent().is_some_and(|map| std::fs::create_dir_all(map).is_ok())
            && serde_json::to_vec(g).is_ok_and(|tekst| std::fs::write(&nieuw, tekst).is_ok())
            && std::fs::rename(&nieuw, &pad).is_ok()
    });
    if !gelukt {
        let _ = std::fs::remove_file(&pad);
    }
}

/// Na het openen van een bestand, of met niets erin bij een nieuw project.
#[tauri::command(async)]
pub fn ifcx_onthoud(app: tauri::AppHandle, geopend: Option<Opened>) {
    onthoud(&app, geopend.as_ref());
}

/// Bij het starten: het bestand dat de vorige keer openstond, zoals het toen was.
#[tauri::command(async)]
pub fn ifcx_herinner(app: tauri::AppHandle) -> Option<Opened> {
    serde_json::from_slice(&std::fs::read(geheugen(&app)?).ok()?).ok()
}
