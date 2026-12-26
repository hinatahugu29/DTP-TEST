//! Direct vector PDF export: asks WebView2 to print the page to a file, which
//! keeps text selectable without going through the system print dialog.

use tauri_plugin_fs::FsExt;

/// Print the current document (its `@media print` view) to `path`.
/// The page size is given in inches and must match the CSS `@page` size.
#[tauri::command(async)]
pub fn print_to_pdf(
    window: tauri::WebviewWindow,
    path: String,
    width_in: f64,
    height_in: f64,
) -> Result<(), String> {
    let is_pdf = std::path::Path::new(&path)
        .extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case("pdf"));
    if !is_pdf {
        return Err("保存先には .pdf ファイルを指定してください。".into());
    }
    // Only a file the user picked in the save dialog, which adds it to the
    // file system scope. Without this the page could overwrite any PDF.
    if !window.fs_scope().is_allowed(&path) {
        return Err("保存先はダイアログで選んだファイルに限られます。".into());
    }
    platform::print_to_pdf(window, path, width_in, height_in)
}

#[cfg(windows)]
mod platform {
    use std::sync::mpsc;
    use std::time::Duration;

    use tauri::webview::PlatformWebview;
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2Environment6, ICoreWebView2_7,
    };
    use webview2_com::PrintToPdfCompletedHandler;
    use windows::core::{Interface, HSTRING};

    /// Large merged documents take a while; this only guards against a hang.
    const TIMEOUT: Duration = Duration::from_secs(300);

    type Outcome = Result<(), String>;

    pub fn print_to_pdf(
        window: tauri::WebviewWindow,
        path: String,
        width_in: f64,
        height_in: f64,
    ) -> Outcome {
        let (tx, rx) = mpsc::channel::<Outcome>();
        window
            .with_webview(move |webview| {
                let done = tx.clone();
                if let Err(err) = start(&webview, &path, width_in, height_in, done) {
                    let _ = tx.send(Err(format!("PDF出力を開始できませんでした: {err}")));
                }
            })
            .map_err(|err| err.to_string())?;
        rx.recv_timeout(TIMEOUT)
            .map_err(|_| "PDF出力が時間内に完了しませんでした。".to_string())?
    }

    fn start(
        webview: &PlatformWebview,
        path: &str,
        width_in: f64,
        height_in: f64,
        done: mpsc::Sender<Outcome>,
    ) -> windows::core::Result<()> {
        // SAFETY: called on the webview's own (main) thread by `with_webview`,
        // with interfaces that Tauri keeps alive for the window's lifetime.
        unsafe {
            let core: ICoreWebView2_7 = webview.controller().CoreWebView2()?.cast()?;
            let environment: ICoreWebView2Environment6 = webview.environment().cast()?;
            let settings = environment.CreatePrintSettings()?;
            settings.SetPageWidth(width_in)?;
            settings.SetPageHeight(height_in)?;
            settings.SetMarginTop(0.0)?;
            settings.SetMarginBottom(0.0)?;
            settings.SetMarginLeft(0.0)?;
            settings.SetMarginRight(0.0)?;
            settings.SetShouldPrintBackgrounds(true)?;
            settings.SetShouldPrintHeaderAndFooter(false)?;

            let handler = PrintToPdfCompletedHandler::create(Box::new(move |result, success| {
                let outcome = match result {
                    Err(err) => Err(format!("PDFの書き込みに失敗しました: {err}")),
                    Ok(()) if !success => Err(
                        "PDFを書き込めませんでした。同じファイルを他のアプリで開いていないか確認してください。"
                            .to_string(),
                    ),
                    Ok(()) => Ok(()),
                };
                let _ = done.send(outcome);
                Ok(())
            }));
            core.PrintToPdf(&HSTRING::from(path), &settings, &handler)
        }
    }
}

#[cfg(not(windows))]
mod platform {
    pub fn print_to_pdf(
        _window: tauri::WebviewWindow,
        _path: String,
        _width_in: f64,
        _height_in: f64,
    ) -> Result<(), String> {
        Err("この機能は Windows 版でのみ利用できます。「印刷」からPDFに保存してください。".into())
    }
}
