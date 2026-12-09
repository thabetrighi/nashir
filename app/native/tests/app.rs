//! Nashir's interface, run headless on NSH's real engine (`cargo test`):
//! `App.tsx` is built as `nsh run` builds it, against NSH's sets and this
//! crate's (`nashir/native`), on a Windows desktop environment, and driven
//! by texts, accessibility labels and test ids.

use std::path::PathBuf;
use std::sync::OnceLock;
use std::time::{Duration, Instant};

use nsh_core::element::Registry;
use nsh_core::geometry::{size, Points};
use nsh_core::platform::{Idiom, Locale, Os};
use nsh_engine::{Bundle, EngineConfig};
use nsh_testing::Headless;

fn ui_sets() -> Vec<Registry> {
    vec![nsh_base::registry(), nashir_native::registry()]
}

fn app() -> Bundle {
    static APP: OnceLock<Bundle> = OnceLock::new();
    APP.get_or_init(|| {
        let entry = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../App.tsx");
        nsh_testing::compile_tsx(entry, &ui_sets()).expect("App.tsx builds")
    })
    .clone()
}

/// The app in a 1280×860 Windows window, with the user's locale `locale`.
fn desktop(locale: &str) -> Headless {
    let mut config = EngineConfig {
        ui_sets: ui_sets(),
        ..EngineConfig::new(app())
    };
    let window = size(Points(1280.0), Points(860.0));
    config.viewport = window;
    config.environment.window = window;
    config.environment.os = Os::Windows;
    config.environment.idiom = Idiom::Desktop;
    config.environment.file_requests = true;
    config.environment.rtl = locale.starts_with("ar");
    config.environment.locale = Locale::parse(locale).unwrap();
    Headless::start(config).expect("the engine starts")
}

/// The app on a 390×844 Android phone.
fn phone(locale: &str) -> Headless {
    let mut config = EngineConfig {
        ui_sets: ui_sets(),
        ..EngineConfig::new(app())
    };
    let window = size(Points(390.0), Points(844.0));
    config.viewport = window;
    config.environment.window = window;
    config.environment.os = Os::Android;
    config.environment.idiom = Idiom::Phone;
    config.environment.rtl = locale.starts_with("ar");
    config.environment.locale = Locale::parse(locale).unwrap();
    Headless::start(config).expect("the engine starts")
}

fn temp_dir(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("nashir-ui-{name}-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    dir
}

fn file_url(path: &std::path::Path) -> String {
    let p = path.to_string_lossy().replace('\\', "/");
    let p = p.replace(' ', "%20");
    if p.starts_with('/') {
        format!("file://{p}")
    } else {
        format!("file:///{p}")
    }
}

#[test]
fn arabic_first_run_shows_the_tour_in_arabic() {
    let mut app = desktop("ar-DZ");
    app.wait_for("مرحباً بك في ناشر").unwrap();
    // The interface is Arabic: the sidebar's tabs, the outline.
    app.wait_for("المحتويات").unwrap();
    assert!(app.shows("الإشارات"));
    assert!(app.shows("النص العربي والاتجاه"), "{:?}", app.screen().texts());
    // Pressing an outline entry scrolls the reader to its section, where
    // the Mermaid flowchart's Arabic labels are native texts.
    app.press("label:عنوان المستوى 2: مخططات Mermaid").unwrap();
    app.wait_for("تحليل في Rust").unwrap();
    assert!(app.shows("فتح الملف"));
}

#[test]
fn search_counts_and_highlights_matches() {
    let mut app = desktop("en-US");
    app.wait_for("Welcome to Nashir").unwrap();
    let expected = {
        let doc = nashir_engine::Document::parse(include_str!("../welcome/en.md").to_owned());
        nashir_engine::search_document(&doc, "rust", 2000).total
    };
    assert!(expected > 1);
    app.press_key("mod+f").unwrap();
    app.type_text("id:search-input", "RUST").unwrap();
    app.wait_for(&format!("1 of {expected}")).unwrap();
    app.press("label:Next result").unwrap();
    app.wait_for(&format!("2 of {expected}")).unwrap();
    app.press_key("escape").unwrap();
    app.wait_for_gone(&format!("2 of {expected}"), Duration::from_secs(5))
        .unwrap();
}

#[test]
fn dropped_files_open_and_others_are_reported() {
    let dir = temp_dir("drop");
    let doc = dir.join("دليل.md");
    std::fs::write(
        &doc,
        "# دليل الاستخدام\n\nمرحباً بالقارئ.\n\n## التثبيت\n\nخطوات التثبيت.\n",
    )
    .unwrap();
    let pdf = dir.join("report.pdf");
    std::fs::write(&pdf, b"%PDF-1.4\0\0").unwrap();

    let mut app = desktop("en-US");
    app.wait_for("Welcome to Nashir").unwrap();
    app.drop_files("id:reader", vec![file_url(&doc), file_url(&pdf)])
        .unwrap();
    app.wait_for("دليل الاستخدام").unwrap();
    app.wait_for("Nashir skipped 1 file(s) that aren't Markdown.")
        .unwrap();
    // The new tab is labelled with its file name.
    assert!(app.screen().matches("label:Document دليل.md").unwrap());
}

#[test]
fn a_missing_file_explains_itself() {
    let dir = temp_dir("missing");
    let mut app = desktop("en-US");
    app.wait_for("Welcome to Nashir").unwrap();
    app.drop_files("id:reader", vec![file_url(&dir.join("gone.md"))])
        .unwrap();
    app.wait_for("Couldn't open the document").unwrap();
    app.wait_for("The file wasn't found. It may have been moved or deleted.")
        .unwrap();
    assert!(app.shows("Try again"));
}

#[test]
fn the_open_dialog_opens_files() {
    let dir = temp_dir("open");
    let doc = dir.join("notes.md");
    std::fs::write(&doc, "# Release notes\n\n- First item\n").unwrap();
    let mut app = desktop("en-US");
    app.wait_for("Welcome to Nashir").unwrap();
    app.on_pick_paths(vec![doc]).unwrap();
    app.press_key("mod+o").unwrap();
    app.wait_for("Release notes").unwrap();
    app.wait_for("First item").unwrap();
}

#[test]
fn unsupported_diagrams_show_a_clear_message() {
    let dir = temp_dir("mermaid");
    let doc = dir.join("diagram.md");
    std::fs::write(&doc, "# Diagrams\n\n```mermaid\nrequirementDiagram\n  title Reach\n```\n\n```mermaid\npie title Pets\n  \"Dogs\" : 3\n  \"Cats\" : 1\n```\n").unwrap();
    let mut app = desktop("en-US");
    app.wait_for("Welcome to Nashir").unwrap();
    app.drop_files("id:reader", vec![file_url(&doc)]).unwrap();
    app.wait_for("The “requirementDiagram” diagram type isn't supported yet.")
        .unwrap();
    // The pie chart next to it is drawn: its title and legend are texts.
    app.wait_for("Pets").unwrap();
    assert!(app.shows("Dogs") && app.shows("Cats"));
    assert!(app.shows("75%"));
}

#[test]
fn settings_switch_the_interface_language() {
    let mut app = desktop("en-US");
    app.wait_for("Welcome to Nashir").unwrap();
    app.press("label:Settings (Ctrl+,)").unwrap();
    app.wait_for("Interface language").unwrap();
    app.press("label:Français").unwrap();
    app.wait_for("Langue de l'interface").unwrap();
    app.press("label:العربية").unwrap();
    app.wait_for("لغة الواجهة").unwrap();
}

#[test]
fn a_ten_megabyte_document_opens_quickly() {
    let dir = temp_dir("large");
    let doc = dir.join("large.md");
    let block = "## قسم\n\nفقرة عربية مع English text و`code` و**تنسيق**.\n\n| أ | ب |\n|---|---|\n| 1 | 2 |\n\n```rust\nfn main() {}\n```\n\n";
    let mut text = String::from("# مستند كبير\n\n");
    while text.len() < 10 * 1024 * 1024 {
        text.push_str(block);
    }
    std::fs::write(&doc, &text).unwrap();
    let mut app = desktop("en-US");
    app.wait_for("Welcome to Nashir").unwrap();
    let started = Instant::now();
    app.drop_files("id:reader", vec![file_url(&doc)]).unwrap();
    app.wait_for_within("مستند كبير", Duration::from_secs(30))
        .unwrap();
    let elapsed = started.elapsed();
    eprintln!("10 MB document shown in {elapsed:?}");
    assert!(elapsed < Duration::from_secs(20), "took {elapsed:?}");
}

#[test]
fn tabs_close_reopen_and_change_detection() {
    let dir = temp_dir("tabs");
    let doc = dir.join("live.md");
    std::fs::write(&doc, "# Version one\n\nText.\n").unwrap();
    let mut app = desktop("en-US");
    app.wait_for("Welcome to Nashir").unwrap();
    app.drop_files("id:reader", vec![file_url(&doc)]).unwrap();
    app.wait_for("Version one").unwrap();

    // The file changes on disk: a banner offers to reload it.
    std::thread::sleep(Duration::from_millis(1100));
    std::fs::write(&doc, "# Version two\n\nText.\n").unwrap();
    app.wait_for_within("This file changed outside Nashir.", Duration::from_secs(8))
        .unwrap();
    app.press("label:Reload").unwrap();
    app.wait_for("Version two").unwrap();

    // Ctrl+W closes it; Ctrl+Shift+T brings it back.
    app.press_key("mod+w").unwrap();
    app.wait_for_gone("Version two", Duration::from_secs(5)).unwrap();
    app.press_key("mod+shift+t").unwrap();
    app.wait_for("Version two").unwrap();
}

#[test]
fn headings_can_be_bookmarked() {
    let dir = temp_dir("bookmarks");
    let doc = dir.join("guide.md");
    std::fs::write(
        &doc,
        "# Guide\n\nIntro.\n\n## Install\n\nSteps.\n\n## Usage\n\nMore.\n",
    )
    .unwrap();
    let mut app = desktop("en-US");
    app.wait_for("Welcome to Nashir").unwrap();
    app.drop_files("id:reader", vec![file_url(&doc)]).unwrap();
    app.wait_for("Steps.").unwrap();
    app.press("label:Add bookmark >> nth=1").unwrap();
    app.press("label:Bookmarks").unwrap();
    app.wait_for("label:Remove bookmark").unwrap();
    assert!(app.shows("Install"));
}

#[test]
fn diagrams_zoom_and_expand() {
    let dir = temp_dir("expand");
    let doc = dir.join("flow.md");
    std::fs::write(
        &doc,
        "# Flow\n\n```mermaid\nflowchart LR\n  A[Start] --> B[Finish]\n```\n",
    )
    .unwrap();
    let mut app = desktop("en-US");
    app.wait_for("Welcome to Nashir").unwrap();
    app.drop_files("id:reader", vec![file_url(&doc)]).unwrap();
    app.wait_for("Start").unwrap();
    // Diagrams open fitted to the page; the percentage resets them to 100 %.
    app.press("label:Actual size (100%)").unwrap();
    app.wait_for("100%").unwrap();
    app.press("label:Zoom in").unwrap();
    app.wait_for("125%").unwrap();
    app.press("label:Expand").unwrap();
    // The expanded view brings a second toolbar with its own zoom.
    app.wait_for("label:Zoom in >> nth=1").unwrap();
    assert_eq!(app.screen().count("label:Zoom in").unwrap(), 2);
    app.press_key("escape").unwrap();
    app.wait_for_gone("label:Zoom in >> nth=1", Duration::from_secs(5))
        .unwrap();
}

#[test]
fn themes_and_comfort_mode() {
    let mut app = desktop("en-US");
    app.wait_for("Welcome to Nashir").unwrap();
    app.press("label:Settings (Ctrl+,)").unwrap();
    app.press("label:Appearance").unwrap();
    app.press("label:Paper").unwrap();
    app.press("label:Dark").unwrap();
    app.press("label:Comfort reading mode").unwrap();
    app.press_key("escape").unwrap();
    // Comfort mode hides the sidebar and the status bar.
    app.wait_for_gone("Contents", Duration::from_secs(5)).unwrap();
    assert!(!app.shows("222 words"));
    app.press_key("mod+shift+m").unwrap();
    app.wait_for("Contents").unwrap();
}

#[test]
fn on_a_phone_the_outline_is_a_drawer() {
    let mut app = phone("en-US");
    app.wait_for("Welcome to Nashir").unwrap();
    // A narrow window shows the document alone; the outline waits in a drawer.
    assert!(!app.shows("Contents"), "{:?}", app.screen().texts());
    app.press("label:Sidebar (Ctrl+B)").unwrap();
    app.wait_for("Contents").unwrap();
    // Choosing a heading goes there and closes the drawer.
    app.press("label:Heading level 2: Diagrams").unwrap();
    app.wait_for_gone("Contents", Duration::from_secs(5)).unwrap();
}

#[test]
fn settings_offer_the_start_mode_and_fit_a_phone() {
    let mut app = phone("ar-DZ");
    app.wait_for("مرحباً بك في ناشر").unwrap();
    app.press("label:الإعدادات (Ctrl+,)").unwrap();
    app.wait_for("عند الفتح").unwrap();
    assert!(app.shows("ملء الشاشة"));
    assert!(app.shows("حجم عادي"));
}

#[test]
fn settings_pages_group_the_options() {
    let mut app = desktop("en-US");
    app.wait_for("Welcome to Nashir").unwrap();
    app.press("label:Settings (Ctrl+,)").unwrap();
    for (page, option) in [
        ("Reading", "Text size"),
        ("Documents", "Tell me when a file changes"),
        ("Diagrams", "Fit to width"),
        ("Updates", "Check for updates automatically"),
        ("Privacy", "Nashir is fully local: it never sends your documents or usage data anywhere, and needs no account or internet connection to read."),
        ("About", "Restore defaults"),
    ] {
        app.press(&format!("label:{page}")).unwrap();
        app.wait_for(option).unwrap_or_else(|e| panic!("{page}: {e}"));
    }
    // The Updates page offers a manual check.
    app.press("label:Updates").unwrap();
    assert!(app.shows("Check for updates"));
}

#[test]
fn the_status_bar_can_be_hidden() {
    let mut app = desktop("en-US");
    app.wait_for("Welcome to Nashir").unwrap();
    assert!(app.shows("Left to right"));
    app.press("label:Settings (Ctrl+,)").unwrap();
    app.press("label:Status bar").unwrap();
    app.press_key("escape").unwrap();
    app.wait_for_gone("Left to right", Duration::from_secs(5)).unwrap();
}

/// The `(x, width)` of the laid-out text view whose text is `text`.
fn text_box(app: &Headless, text: &str) -> (f32, f32) {
    let node = app
        .screen()
        .layout_nodes()
        .into_iter()
        .find(|n| n.text.as_ref().is_some_and(|t| t.text.text == text))
        .unwrap_or_else(|| panic!("no text `{text}` on screen"));
    (node.bounds.origin.x.0, node.bounds.size.width.0)
}

#[test]
fn list_bullets_sit_on_the_side_of_their_direction() {
    let dir = temp_dir("bullets");
    let doc = dir.join("lists.md");
    std::fs::write(
        &doc,
        "# قوائم\n\nنص عربي قبل القائمة.\n\n- خطة صارمة\n- استرشادية\n\n> اقتباس عربي\n\n# Lists\n\nSome English before the list.\n\n- Strict plan\n- Advisory\n",
    )
    .unwrap();
    let mut app = desktop("ar-DZ");
    app.wait_for("مرحباً بك في ناشر").unwrap();
    app.drop_files("id:reader", vec![file_url(&doc)]).unwrap();
    app.wait_for("خطة صارمة").unwrap();

    // Right to left: the bullet comes after the text's end (on its right).
    let (text_x, text_w) = text_box(&app, "خطة صارمة");
    let bullet = app
        .screen()
        .layout_nodes()
        .into_iter()
        .filter(|n| n.text.as_ref().is_some_and(|t| t.text.text == "•"))
        .map(|n| n.bounds.origin.x.0)
        .next()
        .expect("a bullet");
    assert!(
        bullet >= text_x + text_w - 1.0,
        "Arabic bullet at {bullet} should be right of the text ({text_x}..{})",
        text_x + text_w
    );

    // Left to right (the English list further down): before the text.
    let (en_x, _) = text_box(&app, "Strict plan");
    let bullets: Vec<f32> = app
        .screen()
        .layout_nodes()
        .into_iter()
        .filter(|n| n.text.as_ref().is_some_and(|t| t.text.text == "•"))
        .map(|n| n.bounds.origin.x.0)
        .collect();
    assert!(
        bullets.iter().any(|&b| b < en_x),
        "an English bullet should be left of its text at {en_x}: {bullets:?}"
    );
}

#[test]
fn a_new_document_can_be_typed_previewed_and_closing_asks_to_save() {
    let mut app = desktop("en-US");
    app.wait_for("Welcome to Nashir").unwrap();
    app.press_key("mod+n").unwrap();
    // A new document opens for editing, named Untitled.md.
    app.wait_for("id:editor").unwrap();
    assert!(app.shows("Untitled.md"), "{:?}", app.screen().texts());
    app.type_text("id:editor", "# Hello draft\n\nSome **text**").unwrap();
    // Unsaved edits show in the bar; split view previews the Markdown.
    app.wait_for("Unsaved changes").unwrap();
    app.press("label:Split").unwrap();
    app.wait_for("Hello draft >> nth=1").unwrap();
    // Closing asks first.
    app.press_key("mod+w").unwrap();
    app.wait_for("Save changes to Untitled.md?").unwrap();
    app.press("label:Cancel").unwrap();
    app.wait_for_gone("Save changes to Untitled.md?", Duration::from_secs(5))
        .unwrap();
    app.press_key("mod+w").unwrap();
    app.press("label:Don't save").unwrap();
    app.wait_for_gone("id:editor", Duration::from_secs(5)).unwrap();
}

#[test]
fn the_expanded_diagram_has_a_clear_close_button() {
    let dir = temp_dir("close");
    let doc = dir.join("flow.md");
    std::fs::write(&doc, "# Flow\n\n```mermaid\nflowchart TD\n  A --> B --> C --> D\n```\n").unwrap();
    let mut app = desktop("en-US");
    app.wait_for("Welcome to Nashir").unwrap();
    app.drop_files("id:reader", vec![file_url(&doc)]).unwrap();
    app.wait_for("label:Expand").unwrap();
    app.press("label:Expand").unwrap();
    app.wait_for("label:Close >> nth=0").unwrap();
    assert!(app.shows("Drag to move · Ctrl + wheel to zoom · Esc or Close to leave"), "{:?}", app.screen().texts());
    app.press("label:Close").unwrap();
    app.wait_for_gone("Drag to move · Ctrl + wheel to zoom · Esc or Close to leave", Duration::from_secs(5)).unwrap();
}

#[test]
fn switching_to_edit_and_split_is_quick() {
    let dir = temp_dir("speed");
    let doc = dir.join("big.md");
    let block = "## قسم\n\nفقرة عربية مع English text و`code` و**تنسيق**.\n\n- عنصر\n- عنصر آخر\n\n```mermaid\nflowchart LR\n  A --> B\n```\n\n";
    std::fs::write(&doc, format!("# Big\n\n{}", block.repeat(std::env::var("N").ok().and_then(|n| n.parse().ok()).unwrap_or(150)))).unwrap();
    let mut app = desktop("en-US");
    app.wait_for("Welcome to Nashir").unwrap();
    app.drop_files("id:reader", vec![file_url(&doc)]).unwrap();
    app.wait_for("label:Split").unwrap();
    for view in ["Split", "Edit", "Read", "Edit"] {
        let started = Instant::now();
        app.press(&format!("label:{view}")).unwrap();
        app.wait_for(match view { "Read" => "id:reader", _ => "id:editor" }).unwrap();
        eprintln!("{view}: {:?}", started.elapsed());
    }
    for view in ["Split", "Edit"] {
        app.press(&format!("label:{view}")).unwrap();
        app.wait_for("id:editor").unwrap();
        let started = Instant::now();
        app.type_text("id:editor", "x").unwrap();
        eprintln!("type in {view}: {:?}", started.elapsed());
        std::thread::sleep(Duration::from_millis(900));
        let started = Instant::now();
        app.type_text("id:editor", "y").unwrap();
        eprintln!("type after parse in {view}: {:?}", started.elapsed());
    }
}

#[test]
fn the_command_palette_runs_commands_and_jumps_to_headings() {
    let mut app = desktop("en-US");
    app.wait_for("Welcome to Nashir").unwrap();
    app.press_key("mod+p").unwrap();
    app.wait_for("id:palette-input").unwrap();
    assert!(app.shows("New document"), "{:?}", app.screen().texts());
    app.type_text("id:palette-input", "new doc").unwrap();
    app.press_key("enter").unwrap();
    app.wait_for("id:editor").unwrap();
    app.press_key("mod+p").unwrap();
    app.type_text("id:palette-input", "nothing-matches-this").unwrap();
    app.wait_for("Nothing matches.").unwrap();
    app.press_key("escape").unwrap();
    app.wait_for_gone("id:palette-input", Duration::from_secs(5)).unwrap();
}
