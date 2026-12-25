use std::sync::OnceLock;

use typst::diag::{FileError, FileResult};
use typst::foundations::{Bytes, Datetime, Duration};
use typst::syntax::{FileId, Source};
use typst::text::{Font, FontBook};
use typst::utils::LazyHash;
use typst::{Library, LibraryExt, World, WorldExt};
use typst_kit::datetime::Time;
use typst_kit::fonts::FontStore;
use typst_layout::PagedDocument;
use typst_svg::SvgOptions;

struct SharedTypstResources {
    library: LazyHash<Library>,
    fonts: FontStore,
}

static TYPST_RESOURCES: OnceLock<SharedTypstResources> = OnceLock::new();

fn shared_resources() -> &'static SharedTypstResources {
    TYPST_RESOURCES.get_or_init(|| {
        let mut fonts = FontStore::new();
        fonts.extend(typst_kit::fonts::system());
        fonts.extend(typst_kit::fonts::embedded());

        SharedTypstResources {
            library: LazyHash::new(Library::default()),
            fonts,
        }
    })
}

struct DtpTypstWorld {
    source: Source,
    time: Time,
    resources: &'static SharedTypstResources,
}

impl DtpTypstWorld {
    fn new(code: String) -> Self {
        Self {
            source: Source::detached(code),
            time: Time::system(),
            resources: shared_resources(),
        }
    }
}

impl World for DtpTypstWorld {
    fn library(&self) -> &LazyHash<Library> {
        &self.resources.library
    }

    fn book(&self) -> &LazyHash<FontBook> {
        self.resources.fonts.book()
    }

    fn main(&self) -> FileId {
        self.source.id()
    }

    fn source(&self, id: FileId) -> FileResult<Source> {
        if id == self.source.id() {
            Ok(self.source.clone())
        } else {
            Err(FileError::NotFound(id.vpath().get_without_slash().into()))
        }
    }

    fn file(&self, id: FileId) -> FileResult<Bytes> {
        Err(FileError::NotFound(id.vpath().get_without_slash().into()))
    }

    fn font(&self, index: usize) -> Option<Font> {
        self.resources.fonts.font(index)
    }

    fn today(&self, offset: Option<Duration>) -> Option<Datetime> {
        self.time.today(offset)
    }
}

/// Sanitize a CSS hex color string (e.g. "#1e293b") for Typst `rgb(...)`.
fn sanitize_hex_color(color: &str) -> String {
    let trimmed = color.trim();
    if trimmed.starts_with('#')
        && (trimmed.len() == 4 || trimmed.len() == 7 || trimmed.len() == 9)
        && trimmed[1..].chars().all(|c| c.is_ascii_hexdigit())
    {
        trimmed.to_string()
    } else {
        "#1e293b".to_string()
    }
}

/// Compile a Typst snippet into an inline SVG string.
///
/// Automatically prepends a page & typography preamble matching the DTP
/// element's width (px -> pt at 96dpi: 1px = 0.75pt), font size, color, and
/// Japanese-friendly system font fallback chain. Users can still override
/// `#set page(...)` or `#set text(...)` in their own snippet.
pub fn render_typst_to_svg(
    user_source: &str,
    width_px: f64,
    font_size_px: f64,
    color: &str,
) -> Result<String, String> {
    if user_source.trim().is_empty() {
        return Ok(String::new());
    }

    let width_pt = (width_px.max(40.0) * 0.75).round();
    let font_size_pt = (font_size_px.clamp(6.0, 120.0) * 0.75 * 10.0).round() / 10.0;
    let safe_color = sanitize_hex_color(color);

    let preamble = format!(
        "#set page(width: {width_pt}pt, height: auto, margin: 0pt, fill: none)\n\
         #set text(size: {font_size_pt}pt, fill: rgb(\"{safe_color}\"), lang: \"ja\", font: (\"Yu Gothic\", \"Meiryo\", \"Hiragino Kaku Gothic ProN\", \"MS Gothic\", \"Libertinus Serif\", \"New Computer Modern\"))\n"
    );
    let preamble_lines = preamble.lines().count();
    let full_source = format!("{preamble}{user_source}");

    let world = DtpTypstWorld::new(full_source);
    let warned = typst::compile::<PagedDocument>(&world);
    // Typst memoizes every compilation globally; drop entries that recent runs
    // no longer use, or memory grows with each keystroke.
    typst::comemo::evict(10);

    match warned.output {
        Ok(document) => {
            let pages = document.pages();
            if pages.is_empty() {
                return Ok(String::new());
            }
            let opts = SvgOptions::default();
            if pages.len() == 1 {
                Ok(typst_svg::svg(&pages[0], &opts))
            } else {
                let svgs: Vec<String> = pages
                    .iter()
                    .map(|p| typst_svg::svg(p, &opts))
                    .collect();
                Ok(svgs.join("\n"))
            }
        }
        Err(errors) => {
            let messages: Vec<String> = errors
                .iter()
                .map(|err| {
                    let loc = world
                        .range(err.span)
                        .and_then(|r| world.source.lines().byte_to_line(r.start))
                        .map(|line| {
                            let user_line = line.saturating_sub(preamble_lines) + 1;
                            format!("L{user_line}: ")
                        })
                        .unwrap_or_default();
                    format!("{loc}{}", err.message)
                })
                .collect();
            Err(messages.join("\n"))
        }
    }
}

// `async` runs this off the main thread: the first call scans all system fonts
// and would otherwise freeze the window.
#[tauri::command(async)]
pub fn render_typst_svg(
    source: String,
    width_px: f64,
    font_size_px: f64,
    color: String,
) -> Result<String, String> {
    render_typst_to_svg(&source, width_px, font_size_px, &color)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renders_math_and_japanese_to_svg() {
        let code = "= Typst テスト\n日本語テキストと数式: $ sum_(k=1)^n k = (n(n+1)) / 2 $";
        let svg = render_typst_to_svg(code, 320.0, 14.0, "#1e293b").expect("typst compile failed");
        assert!(svg.contains("<svg"), "expected SVG output");
        assert!(svg.contains("</svg>"), "expected closing SVG tag");
    }

    #[test]
    fn reports_adjusted_line_number_on_syntax_error() {
        let err = render_typst_to_svg("hello\n#unknown_func()", 320.0, 14.0, "#000000")
            .expect_err("expected compile error");
        assert!(err.contains("L2:"), "expected adjusted line L2, got: {err}");
    }

    #[test]
    fn renders_default_and_all_presets_to_svg() {
        let samples = [
            // Default template (after variable substitution)
            "= Typst 組版ブロック\n\n数式も表もベクター品質で高速描画：\n\n$ sum_(k=1)^n k = (n(n+1)) / 2 $\n\n#table(\n  columns: (1fr, 1fr),\n  stroke: 0.5pt + luma(180),\n  [*項目*], [*値*],\n  [ページ], [1 / 3],\n  [日付], [2026-12-25],\n)",
            // Preset 1: Theorem box
            "#rect(fill: rgb(\"#f8fafc\"), stroke: 0.75pt + rgb(\"#cbd5e1\"), radius: 4pt, inset: 8pt)[\n  *定理 (ガウス積分)*\n  $ integral_(-infinity)^infinity e^(-x^2) dif x = sqrt(pi) $\n]",
            // Preset 2: Styled table
            "#table(\n  columns: (auto, 1fr, auto),\n  inset: 6pt,\n  stroke: 0.5pt + luma(180),\n  fill: (_, y) => if y == 0 { rgb(\"#e2e8f0\") },\n  [*No*], [*項目*], [*値*],\n  [1], [ドキュメント], [企画書],\n  [2], [日付], [2026年12月25日],\n)",
            // Preset 3: 2-column layout
            "#columns(2, gutter: 12pt)[\n  = セクション見出し\n  Typst のネイティブ段組エンジンにより、日本語本文も美しく自動折り返しされます。\n  #colbreak()\n  == 右カラム\n  - 箇条書き項目 A\n  - 箇条書き項目 B\n]",
            // Preset 4: Callout block
            "#block(fill: rgb(\"#eff6ff\"), stroke: (left: 3pt + rgb(\"#3b82f6\")), inset: 8pt, width: 100%)[\n  *ポイント*\n\n  変数はそのまま `1` / `3` やカスタム変数と組み合わせて使えます。\n]",
        ];

        for (i, sample) in samples.iter().enumerate() {
            let svg = render_typst_to_svg(sample, 340.0, 13.0, "#1e293b")
                .unwrap_or_else(|e| panic!("preset #{i} failed to compile: {e}"));
            assert!(svg.contains("<svg"), "preset #{i} did not produce SVG");
        }
    }
}
