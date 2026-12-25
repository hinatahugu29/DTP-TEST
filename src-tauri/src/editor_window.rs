//! The content editor's own window. The page opens it with `window.open`, which
//! lets both windows share one JavaScript context, so it is created here in
//! answer to that request rather than through a command.

use std::sync::atomic::{AtomicUsize, Ordering};

use tauri::webview::{NewWindowFeatures, NewWindowResponse};
use tauri::{AppHandle, Manager, Theme, WebviewUrl, WebviewWindow, WebviewWindowBuilder, Wry};

const EDITOR_LABEL: &str = "editor-";

/// Numbers the windows: a label stays taken until its window is fully gone.
static OPENED: AtomicUsize = AtomicUsize::new(0);

/// Close the editor window. Closing it from the page would only take away the
/// contents and leave an empty window behind.
#[tauri::command]
pub fn close_editor_window(app: AppHandle) {
    for (label, window) in app.webview_windows() {
        if label.starts_with(EDITOR_LABEL) {
            let _ = window.destroy();
        }
    }
}

/// Create the main window from `tauri.conf.json` (where it is set not to be
/// created automatically, as the handler has to be there from the start).
pub fn create_main_window(app: &AppHandle) -> tauri::Result<()> {
    let config = &app.config().app.windows[0];
    let handle = app.clone();
    WebviewWindowBuilder::from_config(app, config)?
        .on_new_window(move |url, features| {
            // Anything with an address is a link to somewhere else.
            if url.as_str() != "about:blank" {
                return NewWindowResponse::Deny;
            }
            match create_editor_window(&handle, features) {
                Ok(window) => NewWindowResponse::Create { window },
                Err(err) => {
                    log::error!("could not open the editor window: {err}");
                    NewWindowResponse::Deny
                }
            }
        })
        .build()?;
    Ok(())
}

fn create_editor_window(
    app: &AppHandle,
    features: NewWindowFeatures,
) -> tauri::Result<WebviewWindow<Wry>> {
    let builder = WebviewWindowBuilder::new(
        app,
        format!("{EDITOR_LABEL}{}", OPENED.fetch_add(1, Ordering::Relaxed)),
        WebviewUrl::External("about:blank".parse().expect("a valid address")),
    )
    .window_features(features)
    .title("DTP Web Designer")
    .theme(Some(Theme::Dark))
    .min_inner_size(480.0, 320.0)
    .on_document_title_changed(|window, title| {
        let _ = window.set_title(&title);
    });

    // Owned by the main window: it stays in front of it and closes with it.
    #[cfg(windows)]
    let builder = match app.get_webview_window("main") {
        Some(main) => builder.owner(&main)?,
        None => builder,
    };
    builder.build()
}
