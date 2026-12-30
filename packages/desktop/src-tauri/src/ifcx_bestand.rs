//! Een projectbestand opslaan zonder kwijt te raken wat een ander erin zette.
//!
//! De crate `openaec-file` (openaec/crates, uit de OpenAEC Blueprint) schrijft alleen wat de
//! gebruiker wijzigde in het bestand zoals het nu op schijf staat. Wat een ander programma of een
//! collega er intussen in opsloeg, blijft staan; wijzigden beide dezelfde plek, dan wordt er niets
//! geschreven. De vorige versie van het bestand gaat naar de reservekopieën van OpenAEC.
use openaec_file::{Opened, Saved};
use serde::Serialize;
use std::path::PathBuf;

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
pub fn ifcx_bewaar(pad: String, geopend: Option<Opened>, ours: String, overschrijf: bool) -> Result<Saved, Geweigerd> {
    openaec_file::save(&PathBuf::from(pad), geopend.as_ref(), ours, LOS, overschrijf)
        .map_err(|e| Geweigerd { melding: e.why, botsing: e.clash })
}
