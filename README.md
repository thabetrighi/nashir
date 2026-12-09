<div align="center">

<img src="brand/logo-mark.svg" width="88" alt="">

# ناشر · Nashir

**قارئ ومحرر Markdown أصلي وسريع، بالعربية أولاً**
*A native, fast, Arabic-first Markdown reader and editor*

[![CI](https://github.com/thabetrighi/nashir/actions/workflows/ci.yml/badge.svg)](https://github.com/thabetrighi/nashir/actions/workflows/ci.yml)
[![Release](https://github.com/thabetrighi/nashir/actions/workflows/release.yml/badge.svg)](https://github.com/thabetrighi/nashir/releases)
![Windows 10/11](https://img.shields.io/badge/Windows-10%20%7C%2011-0F766E)
![License: MIT](https://img.shields.io/badge/license-MIT-0F766E)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-0F766E)](CONTRIBUTING.md)
[![Website](https://img.shields.io/badge/website-thabetrighi.github.io%2Fnashir-0F766E)](https://thabetrighi.github.io/nashir/)

[العربية](#العربية) · [English](#english)

</div>

---

<div dir="rtl">

## العربية

**ناشر** قارئ Markdown سريع وخفيف لسطح المكتب، مصمّم للعربية أولاً. يعرض ملفاتك بدقة، ويفهم اتجاه النص الصحيح حتى داخل القوائم والجداول، ويرسم المخططات دون إنترنت. ويمكنك أيضاً كتابة مستند جديد أو لصق Markdown من الحافظة وتحريره مع معاينة حية. كل شيء فيه محلي على جهازك.

### المزايا

- **عربية صحيحة:** اتجاه كل قسم وقائمة وجدول واقتباس يُضبط تلقائياً، مع نصوص عربية وإنجليزية مختلطة.
- **مخططات جاهزة:** 13 نوعاً من مخططات Mermaid تظهر من النص مباشرة، مع تكبير وتصغير وسحب للتنقل وعرض بملء النافذة وتصدير SVG.
- **تحرير وكتابة:** مستند جديد أو لصق من الحافظة، وأوضاع قراءة ومقسوم وتحرير مع شريط تنسيق وحفظ تلقائي للمسودات ولوحة أوامر (Ctrl+P).
- **بحث يفهم العربية:** يتجاهل التشكيل واختلاف الهمزات والتاء المربوطة، مع عدّ النتائج وتمييزها.
- **تنقل مريح:** محتويات تلقائية وتبويبات وإشارات واستعادة الجلسة.
- **سريع:** يفتح الملفات الكبيرة بسلاسة؛ النواة مكتوبة بلغة Rust.
- **تحديث تلقائي:** يخبرك حين يصدر إصدار جديد ويحدّث نفسه بعد التحقق من الملف.
- **خصوصية:** لا حساب ولا تتبّع ولا رفع للملفات.
- **إعدادات منظمة:** سمات فاتحة وورقية وداكنة، وخطوط، وعرض المحتوى، وواجهة بالعربية والإنجليزية والفرنسية.

### التثبيت

نزّل أحدث إصدار من [صفحة الإصدارات](https://github.com/thabetrighi/nashir/releases/latest) أو من [الموقع](https://thabetrighi.github.io/nashir/):

- `…-windows-x64-setup.exe`: مثبّت بسيط يربط ملفات `.md` بالتطبيق.
- `…-windows-x64-portable.zip`: نسخة محمولة تعمل بلا تثبيت.

يعمل على Windows 10 (1809) و11. نسخ macOS وLinux تجريبية.

### المساهمة

نرحب بالمساهمات: ترجمة، أو مخططات، أو اختبارات، أو توثيق. ابدأ من [دليل المساهمة](CONTRIBUTING.md).

### للمطورين

البناء والبنية والاختبارات في مجلد [docs](docs/)، ومنها [دليل البناء](docs/build-and-packaging.md).

</div>

---

## English

**Nashir** (ناشر, *publisher*) is a fast, light Markdown reader for the desktop, designed Arabic-first. It shows your files accurately, gets text direction right even inside lists and tables, and draws diagrams offline. You can also write a new document or paste Markdown from the clipboard and edit it with a live preview. Everything stays on your device.

### Highlights

- **Proper Arabic:** every section, list, table and quote gets its own correct direction, with mixed Arabic and English text.
- **Write and edit:** new documents, paste from the clipboard, Read / Split / Edit views with a formatting toolbar, draft recovery and a command palette (Ctrl+P).
- **Built-in diagrams:** 13 kinds of Mermaid diagrams appear straight from text, with zoom, drag to move around, a full-window view and SVG export.
- **Arabic-aware search:** ignores diacritics and hamza variants, with counts and highlights.
- **Easy navigation:** automatic outline, tabs, bookmarks, restored sessions.
- **Fast:** large files open smoothly; the core is written in Rust.
- **Automatic updates:** tells you when a new version is out and updates itself after checking the download.
- **Private:** no account, no tracking, no uploads.
- **Tidy settings:** light, paper and dark themes, fonts, reading width, and an interface in Arabic, English and French.

### Install

Download the latest version from the [releases page](https://github.com/thabetrighi/nashir/releases/latest) or the [website](https://thabetrighi.github.io/nashir/):

- `…-windows-x64-setup.exe`: a simple installer that also opens `.md` files with Nashir.
- `…-windows-x64-portable.zip`: a portable copy that needs no installation.

Works on Windows 10 (1809) and 11. macOS and Linux builds are experimental.

### Contributing

Contributions are welcome: translations, diagrams, tests and docs. Start with [CONTRIBUTING.md](CONTRIBUTING.md); the Rust engine builds and tests on any OS.

- 🐞 [Report a bug](https://github.com/thabetrighi/nashir/issues/new?template=bug_report.yml) · 💡 [Suggest a feature](https://github.com/thabetrighi/nashir/issues/new?template=feature_request.yml)
- ⭐ If Nashir is useful to you, a star helps others find it.

### For developers

The `app/` folder holds the interface and the Rust native module; `crates/nashir-engine` is the platform-independent core (documents, Arabic search, diagrams). Docs live in [docs/](docs/): [architecture](docs/architecture.md), [build & packaging](docs/build-and-packaging.md), [testing](docs/testing-and-qa.md), [release guide](docs/release-guide.md), [roadmap](docs/roadmap.md), [changelog](CHANGELOG.md).

```sh
cargo test --workspace              # engine tests, any OS
cd app/native && cargo test         # headless interface tests
```

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).

### License

[MIT](LICENSE).
