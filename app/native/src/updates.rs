//! `Updates`: checking GitHub Releases for a newer Nashir, and installing it.
//!
//! The release logic (versions, choosing the installer, reading checksums)
//! is plain functions with unit tests; only [`Updates::check`] and
//! [`Updates::install`] touch the network and the system.

use nsh_core::prelude::*;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

use crate::util::background;

/// Where releases are published.
const RELEASES_API: &str = "https://api.github.com/repos/thabetrighi/nashir/releases/latest";

/// A version as numbers: `v0.3.1` and `0.3.1-beta` read as `[0, 3, 1]`.
pub fn parse_version(text: &str) -> Option<[u64; 3]> {
    let core = text.trim().trim_start_matches(['v', 'V']);
    let core = core.split(['-', '+']).next()?;
    let mut out = [0u64; 3];
    let mut parts = core.split('.');
    for slot in &mut out {
        match parts.next() {
            Some(p) => *slot = p.parse().ok()?,
            None => break,
        }
    }
    Some(out)
}

/// Whether `latest` is a newer version than `current`.
pub fn is_newer(latest: &str, current: &str) -> bool {
    match (parse_version(latest), parse_version(current)) {
        (Some(l), Some(c)) => l > c,
        _ => false,
    }
}

/// The installer to download on this system from a release's assets:
/// `(name, url, size)`.
pub fn pick_asset(release: &Value) -> Option<(String, String, u64)> {
    let want: &[&str] = if cfg!(windows) {
        &["windows-x64-setup.exe"]
    } else if cfg!(target_os = "macos") {
        &["macos-arm64.zip"]
    } else {
        &["linux-x64.tar.gz"]
    };
    release["assets"].as_array()?.iter().find_map(|a| {
        let name = a["name"].as_str()?;
        want.iter().any(|w| name.ends_with(w)).then(|| {
            (
                name.to_owned(),
                a["browser_download_url"].as_str().unwrap_or_default().to_owned(),
                a["size"].as_u64().unwrap_or(0),
            )
        })
    })
}

/// The checksum files of a release's assets (`SHA256SUMS-*.txt`).
pub fn checksum_urls(release: &Value) -> Vec<String> {
    release["assets"]
        .as_array()
        .map(|assets| {
            assets
                .iter()
                .filter(|a| a["name"].as_str().is_some_and(|n| n.starts_with("SHA256SUMS")))
                .filter_map(|a| a["browser_download_url"].as_str().map(str::to_owned))
                .collect()
        })
        .unwrap_or_default()
}

/// The checksum listed for `file` in `sha256sum` output (`<hex>  <name>`).
pub fn checksum_for(sums: &str, file: &str) -> Option<String> {
    sums.lines().find_map(|line| {
        let (hash, name) = line.split_once(char::is_whitespace)?;
        let name = name.trim().trim_start_matches('*');
        (name == file && hash.len() == 64).then(|| hash.to_ascii_lowercase())
    })
}

/// The SHA-256 of `bytes`, in lower-case hex.
pub fn sha256_hex(bytes: &[u8]) -> String {
    Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
}

/// What [`Updates::check`] resolves with, as JSON.
pub fn summarize(release: &Value, current: &str) -> Value {
    let latest = release["tag_name"].as_str().unwrap_or_default().trim_start_matches('v');
    let asset = pick_asset(release);
    json!({
        "current": current,
        "latest": latest,
        "available": !release["draft"].as_bool().unwrap_or(false)
            && is_newer(latest, current),
        "notes": release["body"].as_str().unwrap_or_default(),
        "page": release["html_url"].as_str().unwrap_or_default(),
        "asset": asset.as_ref().map(|a| a.0.clone()),
        "url": asset.as_ref().map(|a| a.1.clone()),
        "size": asset.as_ref().map(|a| a.2).unwrap_or(0),
        "sums": checksum_urls(release),
    })
}

/// Update services.
#[module]
pub struct Updates;

#[module]
impl Updates {
    /// Asks GitHub for the latest release. Resolves with a JSON object:
    /// `{current, latest, available, notes, page, asset, url, size, sums}`.
    pub async fn check(current: String) -> Result<String, String> {
        let response = fetch(
            HttpRequest::get(RELEASES_API)
                .header("Accept", "application/vnd.github+json")
                .header("User-Agent", "Nashir-updater"),
        )
        .await
        .map_err(|e| format!("network:{e}"))?;
        if !response.ok() {
            return Err(format!("network:HTTP {}", response.status()));
        }
        let release: Value =
            serde_json::from_slice(&response.body).map_err(|e| format!("parse:{e}"))?;
        Ok(summarize(&release, &current).to_string())
    }

    /// Downloads the installer at `url`, checks it against the checksum
    /// files `sums`, and starts it. On Windows, an installed copy is
    /// updated silently and restarted; a portable copy is not touched: the
    /// downloaded file's folder is shown instead. Resolves with the path.
    pub async fn install(url: String, asset: String, sums: Vec<String>) -> Result<String, String> {
        let response = fetch(HttpRequest::get(url).header("User-Agent", "Nashir-updater"))
            .await
            .map_err(|e| format!("network:{e}"))?;
        if !response.ok() {
            return Err(format!("network:HTTP {}", response.status()));
        }
        let bytes = response.body;

        let mut expected = None;
        for sum_url in sums {
            if let Ok(r) = fetch(HttpRequest::get(sum_url).header("User-Agent", "Nashir-updater")).await {
                if let Some(h) = checksum_for(&r.text(), &asset) {
                    expected = Some(h);
                    break;
                }
            }
        }
        let expected = expected.ok_or_else(|| "verify:no checksum published".to_owned())?;

        background(move || {
            if sha256_hex(&bytes) != expected {
                return Err("verify:checksum mismatch".to_owned());
            }
            let dir = std::env::temp_dir().join("nashir-update");
            std::fs::create_dir_all(&dir).map_err(|e| format!("io:{e}"))?;
            let file = dir.join(&asset);
            std::fs::write(&file, &bytes).map_err(|e| format!("io:{e}"))?;
            start_installer(&file)?;
            Ok(file.to_string_lossy().into_owned())
        })
        .await?
    }
}

/// Starts the installer silently when this copy was installed by it (the
/// uninstaller sits beside the program), so the app is replaced and comes
/// back; otherwise the file is left for the person (`portable`).
fn start_installer(file: &std::path::Path) -> Result<(), String> {
    #[cfg(windows)]
    {
        let installed = std::env::current_exe()
            .ok()
            .and_then(|e| e.parent().map(|d| d.join("unins000.exe").is_file()))
            .unwrap_or(false);
        if installed {
            std::process::Command::new(file)
                .args(["/SILENT", "/SP-", "/CLOSEAPPLICATIONS", "/RESTARTAPPLICATIONS"])
                .spawn()
                .map_err(|e| format!("io:{e}"))?;
            return Ok(());
        }
        Err("portable".to_owned())
    }
    #[cfg(not(windows))]
    {
        let _ = file;
        Err("portable".to_owned())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn release() -> Value {
        json!({
            "tag_name": "v0.3.0", "body": "Notes", "html_url": "https://x/r", "draft": false,
            "assets": [
                {"name": "Nashir-0.3.0-windows-x64-setup.exe", "browser_download_url": "https://x/s.exe", "size": 10},
                {"name": "Nashir-0.3.0-windows-x64-portable.zip", "browser_download_url": "https://x/p.zip", "size": 11},
                {"name": "Nashir-0.3.0-macos-arm64.zip", "browser_download_url": "https://x/m.zip", "size": 12},
                {"name": "Nashir-0.3.0-linux-x64.tar.gz", "browser_download_url": "https://x/l.tgz", "size": 13},
                {"name": "SHA256SUMS-windows.txt", "browser_download_url": "https://x/sums", "size": 1}
            ]
        })
    }

    #[test]
    fn versions_compare_numerically() {
        assert_eq!(parse_version("v0.10.2"), Some([0, 10, 2]));
        assert_eq!(parse_version("1.2-beta.1"), Some([1, 2, 0]));
        assert_eq!(parse_version("nonsense"), None);
        assert!(is_newer("0.10.0", "0.9.9"));
        assert!(is_newer("v1.0.0", "0.99.0"));
        assert!(!is_newer("0.2.0", "0.2.0"));
        assert!(!is_newer("0.1.9", "0.2.0"));
        assert!(!is_newer("junk", "0.2.0"));
    }

    #[test]
    fn the_installer_for_this_system_is_chosen() {
        let (name, url, size) = pick_asset(&release()).unwrap();
        if cfg!(windows) {
            assert_eq!(name, "Nashir-0.3.0-windows-x64-setup.exe");
            assert_eq!((url.as_str(), size), ("https://x/s.exe", 10));
        } else if cfg!(target_os = "macos") {
            assert!(name.ends_with("macos-arm64.zip"));
        } else {
            assert!(name.ends_with("linux-x64.tar.gz"));
        }
        assert!(pick_asset(&json!({"assets": []})).is_none());
    }

    #[test]
    fn checksums_are_found_by_file_name() {
        let hash = "a".repeat(64);
        let sums = format!("{hash}  Nashir-0.3.0-windows-x64-setup.exe\n{}  other.zip\n", "b".repeat(64));
        assert_eq!(checksum_for(&sums, "Nashir-0.3.0-windows-x64-setup.exe"), Some(hash));
        assert_eq!(checksum_for(&sums, "missing.exe"), None);
        assert_eq!(checksum_urls(&release()), vec!["https://x/sums".to_owned()]);
    }

    #[test]
    fn sha256_matches_the_known_digest() {
        assert_eq!(
            sha256_hex(b"abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }

    #[test]
    fn the_summary_says_whether_an_update_is_available() {
        let s = summarize(&release(), "0.2.0");
        assert_eq!(s["available"], true);
        assert_eq!(s["latest"], "0.3.0");
        assert_eq!(summarize(&release(), "0.3.0")["available"], false);
        let mut draft = release();
        draft["draft"] = json!(true);
        assert_eq!(summarize(&draft, "0.2.0")["available"], false);
    }
}
