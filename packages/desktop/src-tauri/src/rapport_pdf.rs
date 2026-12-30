//! Het rapport als PDF wegschrijven, zonder de printdialoog van het systeem.
//!
//! De frontend zet de vellen klaar (`src/components/rapport/afdruk/drukvellen.ts`)
//! en roept daarna `rapport_pdf_schrijven` aan met de gekozen bestandsnaam. WebView2
//! drukt dan de pagina af zoals de printdialoog dat doet: dezelfde `@media print`,
//! dezelfde vellen, maar met vaste instellingen en naar een bestand.
//!
//! Beschikbaar op Windows, Linux en macOS (op macOS nog experimenteel: de afdrukbewerking van het
//! systeem schrijft het bestand, zonder paneel). Op de andere platformen zegt `rapport_pdf_beschikbaar`
//! nee en blijft de frontend bij `window.print()`; die doet dat ook als het schrijven mislukt.
//! De fouten hier zijn technisch en onvertaald: de leesbare zin eromheen komt uit de
//! vertalingen van de frontend.

/// Kan deze build het rapport zelf wegschrijven?
#[tauri::command]
pub fn rapport_pdf_beschikbaar() -> bool {
    cfg!(any(windows, target_os = "linux", target_os = "macos"))
}

/// Schrijf de pagina van `venster` als PDF naar `pad`. Geeft het aantal bytes terug.
///
/// Asynchroon, en dat moet: `with_webview` draait op de hoofdthread en WebView2
/// meldt zich daar ook terug. Een synchrone opdracht zou die thread vasthouden.
#[cfg(any(windows, target_os = "linux"))]
#[tauri::command]
pub async fn rapport_pdf_schrijven(
    venster: tauri::WebviewWindow,
    pad: String,
    koppen: Option<Vec<crate::bladwijzers::Kop>>,
    // Het papier ("a4" of "letter"). `@page` alleen is niet genoeg: de afdruk naar een
    // bestand krijgt zijn papiermaat mee, anders komen Letter-vellen op A4.
    papier: Option<String>,
) -> Result<u64, String> {
    let doel = std::path::Path::new(&pad);
    if !doel.is_absolute() {
        return Err(format!("not an absolute path: {pad}"));
    }
    if !doel.extension().is_some_and(|e| e.eq_ignore_ascii_case("pdf")) {
        return Err(format!("not a PDF file name: {pad}"));
    }

    let letter = papier.as_deref() == Some("letter");
    let (antwoord, mut uitkomst) = tauri::async_runtime::channel::<Result<(), String>>(1);
    #[cfg(windows)]
    let bestand = pad.clone();
    // De bestandsprinter schrijft eerst naast het doel. Een afgebroken export
    // laat een eerder rapport intact; persist vervangt het na de PDF-controle.
    #[cfg(target_os = "linux")]
    let tijdelijk = tempfile::Builder::new().suffix(".pdf")
        .tempfile_in(doel.parent().ok_or("missing parent directory")?)
        .map_err(|e| e.to_string())?;
    #[cfg(target_os = "linux")]
    let uri = url::Url::from_file_path(tijdelijk.path()).map_err(|_| "invalid PDF path")?;
    venster
        .with_webview(move |webview| {
            #[cfg(target_os = "linux")]
            print_linux(&webview.inner(), uri.as_str(), letter, antwoord);
            #[cfg(windows)]
            {
                let terug = antwoord.clone();
                let klaar = move |r| {
                    let _ = terug.try_send(r);
                };
                // SAFETY: deze closure draait op de hoofdthread, de thread van de webview.
                if let Err(fout) = unsafe { webview2::print_to_pdf(&webview, &bestand, letter, klaar) } {
                    let _ = antwoord.try_send(Err(fout.to_string()));
                }
            }
        })
        .map_err(|e| e.to_string())?;

    // Zonder antwoord is de afhandeling weggegooid: de webview is er niet meer.
    uitkomst.recv().await.ok_or("no answer from the webview")??;
    #[cfg(target_os = "linux")]
    {
        controleer_pdf(tijdelijk.path())?;
        tijdelijk.persist(doel).map_err(|e| e.error.to_string())?;
    }
    let grootte = controleer_pdf(doel)?;
    Ok(zet_bladwijzers(doel, koppen.as_deref().unwrap_or(&[])).unwrap_or(grootte))
}

/// Zet de bladwijzers achter de PDF (`bladwijzers.rs`). Lukt dat niet, dan blijft de PDF
/// zoals hij is: een rapport zonder bladwijzers is nog steeds het rapport.
#[cfg(any(windows, target_os = "linux", target_os = "macos"))]
fn zet_bladwijzers(pad: &std::path::Path, koppen: &[crate::bladwijzers::Kop]) -> Option<u64> {
    use std::io::Write;
    if koppen.is_empty() {
        return None;
    }
    let pdf = std::fs::read(pad).ok()?;
    let erbij = crate::bladwijzers::aanvulling(&pdf, koppen)?;
    let mut bestand = std::fs::OpenOptions::new().append(true).open(pad).ok()?;
    bestand.write_all(&erbij).ok()?;
    Some((pdf.len() + erbij.len()) as u64)
}

#[cfg(not(any(windows, target_os = "linux", target_os = "macos")))]
#[tauri::command]
pub async fn rapport_pdf_schrijven(pad: String, koppen: Option<Vec<crate::bladwijzers::Kop>>, papier: Option<String>) -> Result<u64, String> {
    let _ = (koppen, papier);
    Err(format!("{pad}: only available on Windows, Linux and macOS"))
}

/// macOS (experimenteel): de afdrukbewerking van het systeem, dezelfde als die van de dialoog,
/// maar met de taak "bewaar als PDF" en zonder paneel. Het bestand komt dus uit dezelfde
/// opmaak als wat je in de dialoog ziet. De bewerking meldt niet wanneer ze klaar is: we
/// wachten tot het bestand een complete PDF is en niet meer groeit.
#[cfg(target_os = "macos")]
#[tauri::command]
pub async fn rapport_pdf_schrijven(
    venster: tauri::WebviewWindow,
    pad: String,
    koppen: Option<Vec<crate::bladwijzers::Kop>>,
    papier: Option<String>,
) -> Result<u64, String> {
    let doel = std::path::PathBuf::from(&pad);
    if !doel.is_absolute() {
        return Err(format!("not an absolute path: {pad}"));
    }
    if !doel.extension().is_some_and(|e| e.eq_ignore_ascii_case("pdf")) {
        return Err(format!("not a PDF file name: {pad}"));
    }
    // Eerst naast het doel schrijven, net als op Linux: een afdruk die mislukt laat een
    // eerder rapport staan. De naam is nieuw, zodat een compleet bestand hierna alleen van
    // deze afdruk kan zijn.
    let nu = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
    let tijdelijk = doel.with_file_name(format!(".afdruk-{}-{nu}.pdf", std::process::id()));
    let papier = papier.unwrap_or_else(|| "a4".to_string());
    let (antwoord, mut uitkomst) = tauri::async_runtime::channel::<Result<(), String>>(1);
    let url = tijdelijk.to_str().ok_or_else(|| format!("{pad}: not a valid path"))?.to_string();
    venster
        .with_webview(move |webview| {
            if let Err(fout) = start_pdf_macos(&webview, &url, &papier) {
                let _ = antwoord.try_send(Err(fout));
            } else {
                let _ = antwoord.try_send(Ok(()));
            }
        })
        .map_err(|e| e.to_string())?;
    uitkomst.recv().await.ok_or("no answer from the webview")??;

    let wacht = tijdelijk.clone();
    let geschreven = tauri::async_runtime::spawn_blocking(move || wacht_op_pdf(&wacht))
        .await
        .map_err(|e| e.to_string())
        .and_then(|r| r)
        .and_then(|()| controleer_pdf(&tijdelijk))
        .and_then(|grootte| std::fs::rename(&tijdelijk, &doel).map(|()| grootte).map_err(|e| format!("{pad}: {e}")));
    if geschreven.is_err() {
        let _ = std::fs::remove_file(&tijdelijk);
    }
    let grootte = geschreven?;
    Ok(zet_bladwijzers(&doel, koppen.as_deref().unwrap_or(&[])).unwrap_or(grootte))
}

/// Wacht tot `pad` een complete PDF is (eindigt op `%%EOF`) en een halve seconde niet groeit.
/// Na twee minuten is het mislukt.
#[cfg(target_os = "macos")]
fn wacht_op_pdf(pad: &std::path::Path) -> Result<(), String> {
    use std::{io::{Read, Seek, SeekFrom}, time::{Duration, Instant}};
    let begin = Instant::now();
    let mut vorige = 0u64;
    let mut stabiel_sinds: Option<Instant> = None;
    while begin.elapsed() < Duration::from_secs(120) {
        std::thread::sleep(Duration::from_millis(100));
        let Ok(mut bestand) = std::fs::File::open(pad) else { continue };
        let lengte = bestand.metadata().map(|m| m.len()).unwrap_or(0);
        if lengte == 0 || lengte != vorige {
            vorige = lengte;
            stabiel_sinds = None;
            continue;
        }
        let sinds = *stabiel_sinds.get_or_insert_with(Instant::now);
        let mut staart = vec![0u8; lengte.min(64) as usize];
        let compleet = bestand.seek(SeekFrom::End(-(staart.len() as i64))).is_ok()
            && bestand.read_exact(&mut staart).is_ok()
            && String::from_utf8_lossy(&staart).contains("%%EOF");
        if compleet && sinds.elapsed() >= Duration::from_millis(500) {
            return Ok(());
        }
    }
    Err(format!("{}: the PDF was not written", pad.display()))
}

/// Staat er echt een PDF? Een afdruk zonder inhoud mag niet als gelukt gelden.
#[cfg(any(windows, target_os = "linux", target_os = "macos"))]
fn controleer_pdf(pad: &std::path::Path) -> Result<u64, String> {
    use std::io::Read;
    let mut begin = [0u8; 5];
    let mut bestand = std::fs::File::open(pad).map_err(|e| format!("{}: {e}", pad.display()))?;
    bestand.read_exact(&mut begin).map_err(|e| format!("{}: {e}", pad.display()))?;
    if &begin != b"%PDF-" {
        return Err(format!("{} is not a PDF", pad.display()));
    }
    bestand.metadata().map(|m| m.len()).map_err(|e| format!("{}: {e}", pad.display()))
}

#[cfg(target_os = "linux")]
fn print_linux(
    view: &webkit2gtk::WebView,
    uri: &str,
    letter: bool,
    antwoord: tauri::async_runtime::Sender<Result<(), String>>,
) {
    use webkit2gtk::PrintOperationExt;

    let instellingen = gtk::PrintSettings::new();
    instellingen.set_printer(&webkit2gtk::glib::dgettext(Some("gtk30"), "Print to File"));
    instellingen.set("output-file-format", Some("pdf"));
    instellingen.set("output-uri", Some(uri));
    let pagina = gtk::PageSetup::new();
    pagina.set_paper_size(&gtk::PaperSize::new(Some(if letter { "na_letter" } else { "iso_a4" })));
    pagina.set_top_margin(0.0, gtk::Unit::Mm);
    pagina.set_bottom_margin(0.0, gtk::Unit::Mm);
    pagina.set_left_margin(0.0, gtk::Unit::Mm);
    pagina.set_right_margin(0.0, gtk::Unit::Mm);

    let taak = webkit2gtk::PrintOperation::new(view);
    taak.set_print_settings(&instellingen);
    taak.set_page_setup(&pagina);
    let fout = std::rc::Rc::new(std::cell::RefCell::new(None));
    let bij_fout = fout.clone();
    taak.connect_failed(move |_, e| *bij_fout.borrow_mut() = Some(e.to_string()));
    taak.connect_finished(move |_| {
        let _ = antwoord.try_send(fout.borrow_mut().take().map_or(Ok(()), Err));
    });
    taak.print();
}

#[cfg(windows)]
mod webview2 {
    use tauri::webview::PlatformWebview;
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2Environment6, ICoreWebView2_7, COREWEBVIEW2_PRINT_ORIENTATION_PORTRAIT,
    };
    use webview2_com::PrintToPdfCompletedHandler;
    use windows::core::{Interface, HSTRING};

    /// A4 in inch, de maat die WebView2 wil. De vellen vullen dit vel precies
    /// (`.av-pagina`, `@page rapportvel`), dus de marges zijn nul.
    const A4_BREEDTE: f64 = 210.0 / 25.4;
    const A4_HOOGTE: f64 = 297.0 / 25.4;
    /// US Letter in inch.
    const LETTER_BREEDTE: f64 = 8.5;
    const LETTER_HOOGTE: f64 = 11.0;

    /// Start de afdruk. `klaar` volgt later op dezelfde thread; een fout hier betekent
    /// dat de afdruk niet is begonnen en `klaar` niet komt.
    ///
    /// # Safety
    /// Aanroepen op de thread van de webview.
    pub unsafe fn print_to_pdf(
        webview: &PlatformWebview,
        pad: &str,
        letter: bool,
        klaar: impl FnOnce(Result<(), String>) + 'static,
    ) -> windows::core::Result<()> {
        let kern = webview.controller().CoreWebView2()?.cast::<ICoreWebView2_7>()?;
        let instellingen = webview.environment().cast::<ICoreWebView2Environment6>()?.CreatePrintSettings()?;
        instellingen.SetOrientation(COREWEBVIEW2_PRINT_ORIENTATION_PORTRAIT)?;
        instellingen.SetPageWidth(if letter { LETTER_BREEDTE } else { A4_BREEDTE })?;
        instellingen.SetPageHeight(if letter { LETTER_HOOGTE } else { A4_HOOGTE })?;
        instellingen.SetMarginTop(0.0)?;
        instellingen.SetMarginBottom(0.0)?;
        instellingen.SetMarginLeft(0.0)?;
        instellingen.SetMarginRight(0.0)?;
        instellingen.SetShouldPrintBackgrounds(true)?;
        instellingen.SetShouldPrintHeaderAndFooter(false)?;

        let afgehandeld = PrintToPdfCompletedHandler::create(Box::new(move |fout, gelukt| {
            klaar(match fout {
                Ok(()) if gelukt => Ok(()),
                // WebView2 meldt een bestand dat niet te schrijven is met "niet gelukt" en geen foutcode.
                Ok(()) => Err("PrintToPdf reported failure".to_string()),
                Err(e) => Err(e.to_string()),
            });
            Ok(())
        }));
        kern.PrintToPdf(&HSTRING::from(pad), &instellingen, &afgehandeld)
    }
}

/// Opent de afdrukdialoog van het systeem zelf (alleen macOS)?
///
/// Op macOS doet `window.print()` in de web view niets zichtbaars: er komt geen dialoog en
/// de app blijft wachten. De eigen aanroep van Tauri opent wel de dialoog van macOS, met
/// "Bewaar als PDF". Elders blijft `window.print()` het werk doen.
#[tauri::command]
pub fn systeem_afdrukken_beschikbaar() -> bool {
    cfg!(target_os = "macos")
}

/// Opent de afdrukdialoog van macOS voor de pagina van `venster`. Komt direct terug: de
/// dialoog hangt als blad aan het venster en meldt niet wanneer hij sluit.
#[tauri::command]
pub async fn systeem_afdrukken(venster: tauri::WebviewWindow, papier: String) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        venster
            .with_webview(move |webview| toon_afdrukdialoog(&webview, &papier))
            .map_err(|e| e.to_string())
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (venster, papier);
        Err("De afdrukdialoog van het systeem is er alleen op macOS.".to_string())
    }
}

/// Papierformaat in punten (1 pt = 1/72 inch), staand: "a4" (210 x 297 mm) of anders Letter
/// (8,5 x 11 inch).
#[cfg(target_os = "macos")]
fn papier_punten(papier: &str) -> (f64, f64) {
    match papier {
        "a4" => (595.28, 841.89),
        _ => (612.0, 792.0),
    }
}

/// De afdrukdialoog van macOS als blad aan het venster, zoals Tauri hem opent, maar met het
/// papierformaat en de schaal erin: Tauri laat die weg, en dan komen A4-vellen op Letter
/// terecht en loopt elk vel over. De vellen dragen hun eigen marges, dus die zijn hier nul.
/// Moet op de hoofdthread draaien (`with_webview` doet dat).
#[cfg(target_os = "macos")]
fn toon_afdrukdialoog(webview: &tauri::webview::PlatformWebview, papier: &str) {
    use objc2_app_kit::{NSPrintInfo, NSPrintPanelOptions};
    use objc2_web_kit::WKWebView;

    // SAFETY: `inner()` is the WKWebView of this window, valid for the duration of the closure.
    unsafe {
        let web_view = &*(webview.inner() as *const WKWebView);
        let Some(venster) = web_view.window() else { return };
        let info = NSPrintInfo::sharedPrintInfo();
        stel_papier_in(&info, papier);
        let bewerking = web_view.printOperationWithPrintInfo(&info);
        let paneel = bewerking.printPanel();
        paneel.setOptions(
            paneel.options()
                | NSPrintPanelOptions::ShowsPaperSize
                | NSPrintPanelOptions::ShowsOrientation
                | NSPrintPanelOptions::ShowsScaling,
        );
        bewerking.setCanSpawnSeparateThread(true);
        bewerking.runOperationModalForWindow_delegate_didRunSelector_contextInfo(
            &venster,
            None,
            None,
            std::ptr::null_mut(),
        );
    }
}

/// Papier, afdrukstand en marges van een afdruktaak, voor de dialoog en voor het bestand.
#[cfg(target_os = "macos")]
fn stel_papier_in(info: &objc2_app_kit::NSPrintInfo, papier: &str) {
    use objc2_app_kit::NSPaperOrientation;
    use objc2_foundation::NSSize;
    let (breedte, hoogte) = papier_punten(papier);
    info.setPaperSize(NSSize::new(breedte, hoogte));
    info.setOrientation(NSPaperOrientation::Portrait);
    // De printer drukt niet tot de rand af (hier zo'n 12 pt rondom). Staan de marges op nul,
    // dan pagineert de web view op het hele papier en knipt de printer de rand eraf: elk
    // vel loopt over en er komt een leeg vel achteraan. De marges zijn dus de onbedrukbare
    // randen, en niet gecentreerd: een kleiner vel zou anders in het midden van het papier
    // komen te staan.
    let beeld = info.imageablePageBounds();
    let papier = info.paperSize();
    info.setLeftMargin(beeld.origin.x.max(0.0));
    info.setBottomMargin(beeld.origin.y.max(0.0));
    info.setRightMargin((papier.width - beeld.origin.x - beeld.size.width).max(0.0));
    info.setTopMargin((papier.height - beeld.origin.y - beeld.size.height).max(0.0));
    info.setHorizontallyCentered(false);
    info.setVerticallyCentered(false);
}

/// Start de afdruk naar een bestand, zonder paneel. Een kopie van de afdrukinfo, zodat de
/// taak "bewaar als PDF" de gedeelde instelling van de dialoog niet verandert.
#[cfg(target_os = "macos")]
fn start_pdf_macos(webview: &tauri::webview::PlatformWebview, pad: &str, papier: &str) -> Result<(), String> {
    use objc2::runtime::ProtocolObject;
    use objc2_app_kit::{NSPrintInfo, NSPrintJobSavingURL, NSPrintSaveJob};
    use objc2_foundation::{NSCopying, NSString, NSURL};
    use objc2_web_kit::WKWebView;

    // SAFETY: `inner()` is the WKWebView of this window, valid for the duration of the closure.
    unsafe {
        let web_view = &*(webview.inner() as *const WKWebView);
        let venster = web_view.window().ok_or("the webview has no window")?;
        let info = NSPrintInfo::sharedPrintInfo().copy();
        stel_papier_in(&info, papier);
        info.setJobDisposition(NSPrintSaveJob);
        let url = NSURL::fileURLWithPath(&NSString::from_str(pad));
        info.dictionary().setObject_forKey(&url, ProtocolObject::from_ref(NSPrintJobSavingURL));
        let bewerking = web_view.printOperationWithPrintInfo(&info);
        bewerking.setShowsPrintPanel(false);
        bewerking.setShowsProgressPanel(false);
        bewerking.setCanSpawnSeparateThread(true);
        bewerking.runOperationModalForWindow_delegate_didRunSelector_contextInfo(
            &venster,
            None,
            None,
            std::ptr::null_mut(),
        );
    }
    Ok(())
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    use super::papier_punten;

    /// A4 is 210 x 297 mm; 1 inch = 25,4 mm = 72 pt, dus 210 / 25,4 x 72 = 595,28 pt en
    /// 297 / 25,4 x 72 = 841,89 pt. Letter is 8,5 x 11 inch = 612 x 792 pt.
    #[test]
    fn papier_in_punten() {
        let (b, h) = papier_punten("a4");
        assert!((b - 210.0 / 25.4 * 72.0).abs() < 0.01 && (h - 297.0 / 25.4 * 72.0).abs() < 0.01);
        assert_eq!(papier_punten("letter"), (8.5 * 72.0, 11.0 * 72.0));
        // Een onbekende naam valt terug op Letter, zoals de dialoog doet.
        assert_eq!(papier_punten("onzin"), (612.0, 792.0));
    }
}
