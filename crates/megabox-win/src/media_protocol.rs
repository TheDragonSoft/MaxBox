//! Custom `megabox-media://` Tauri URI protocol handler with HTTP `206 Partial Content`
//! byte-range streaming (for hardware-accelerated MP4/WebM video snaps) and strict root confinement.

use http::{header, Response, StatusCode};
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};

const MAX_RANGE_CHUNK: u64 = 2 * 1024 * 1024; // 2 MiB per streaming chunk

#[derive(Debug, PartialEq, Eq)]
pub enum MediaAccessError {
    Forbidden,
    NotFound,
    Io,
}

/// Parses an HTTP `Range: bytes=start-end` header into inclusive `(start, end)` bounds.
pub fn parse_byte_range(range_header: &str, file_len: u64) -> Option<(u64, u64)> {
    if file_len == 0 {
        return None;
    }
    let spec = range_header.trim().strip_prefix("bytes=")?;
    let first_range = spec.split(',').next()?.trim();
    let (start_str, end_str) = first_range.split_once('-')?;

    if start_str.is_empty() {
        // Suffix range: bytes=-500
        let suffix_len: u64 = end_str.trim().parse().ok()?;
        if suffix_len == 0 {
            return None;
        }
        let start = file_len.saturating_sub(suffix_len);
        Some((start, file_len - 1))
    } else {
        let start: u64 = start_str.trim().parse().ok()?;
        if start >= file_len {
            return None;
        }
        let requested_end = if end_str.trim().is_empty() {
            (start + MAX_RANGE_CHUNK - 1).min(file_len - 1)
        } else {
            end_str.trim().parse::<u64>().ok()?.min(file_len - 1)
        };
        if requested_end < start {
            return None;
        }
        Some((start, requested_end))
    }
}

/// Percent-decodes a URI path string safely.
pub fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(hi), Some(lo)) = (hex_val(bytes[i + 1]), hex_val(bytes[i + 2])) {
                out.push((hi << 4) | lo);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn hex_val(b: u8) -> Option<u8> {
    match b {
        b'0'..=b'9' => Some(b - b'0'),
        b'a'..=b'f' => Some(b - b'a' + 10),
        b'A'..=b'F' => Some(b - b'A' + 10),
        _ => None,
    }
}

/// Normalizes a canonical filesystem path into a forward-slash string with any Windows
/// verbatim `\\?\` prefix stripped (and lowercased on Windows for case-insensitive drive/folder matching).
pub fn normalize_path_for_prefix(path: &Path) -> String {
    let raw = path.to_string_lossy();
    let stripped = raw
        .strip_prefix(r"\\?\UNC\")
        .map(|rest| format!("//{rest}"))
        .or_else(|| raw.strip_prefix(r"\\?\").map(str::to_owned))
        .unwrap_or_else(|| raw.into_owned());
    let slashes = stripped.replace('\\', "/");
    let trimmed = slashes.trim_end_matches('/');
    #[cfg(windows)]
    {
        trimmed.to_ascii_lowercase()
    }
    #[cfg(not(windows))]
    {
        trimmed.to_owned()
    }
}

/// Returns true iff `candidate` is strictly equal to or inside `root` along a path segment boundary.
pub fn path_is_within_root(candidate: &Path, root: &Path) -> bool {
    let cand_norm = normalize_path_for_prefix(candidate);
    let root_norm = normalize_path_for_prefix(root);
    if root_norm.is_empty() {
        return false;
    }
    cand_norm == root_norm
        || (cand_norm.starts_with(&root_norm)
            && cand_norm.as_bytes().get(root_norm.len()) == Some(&b'/'))
}

/// Resolves a requested media path and strictly confines it inside `allowed_roots`
/// (rejecting `..` path traversal and arbitrary filesystem reads with `Forbidden`).
pub fn resolve_confined_media_path(
    allowed_roots: &[PathBuf],
    requested_path: &str,
) -> Result<PathBuf, MediaAccessError> {
    let decoded = percent_decode(requested_path);
    if decoded.is_empty() || decoded.contains('\0') {
        return Err(MediaAccessError::Forbidden);
    }

    let cleaned = decoded.trim_start_matches('/');
    if cleaned.is_empty() {
        return Err(MediaAccessError::Forbidden);
    }

    // Reject explicit parent-dir traversal segments up front.
    let has_parent_dir = Path::new(cleaned)
        .components()
        .any(|c| matches!(c, std::path::Component::ParentDir));
    if has_parent_dir {
        return Err(MediaAccessError::Forbidden);
    }

    let mut candidate_paths: Vec<PathBuf> = Vec::new();
    // On Windows, URIs like `/C:/Steam/...` become `C:/Steam/...` after stripping leading `/`.
    let cleaned_path = PathBuf::from(cleaned);
    let looks_like_windows_drive = cleaned.len() >= 2
        && cleaned.as_bytes()[0].is_ascii_alphabetic()
        && cleaned.as_bytes()[1] == b':';

    if cleaned_path.is_absolute() || looks_like_windows_drive {
        candidate_paths.push(cleaned_path);
    } else {
        // On Unix, also allow absolute `/...` paths if they fall within an allowed root.
        let decoded_path = PathBuf::from(&decoded);
        if decoded_path.is_absolute() {
            candidate_paths.push(decoded_path);
        }
        for root in allowed_roots {
            candidate_paths.push(root.join(cleaned));
        }
    }

    let canonical_roots: Vec<PathBuf> = allowed_roots
        .iter()
        .filter_map(|r| std::fs::canonicalize(r).ok())
        .collect();

    for cand in candidate_paths {
        if !cand.exists() {
            continue;
        }
        let Ok(canon) = std::fs::canonicalize(&cand) else {
            return Err(MediaAccessError::Io);
        };
        if !canon.is_file() {
            return Err(MediaAccessError::Forbidden);
        }
        if canonical_roots
            .iter()
            .any(|root| path_is_within_root(&canon, root))
        {
            return Ok(canon);
        }
        return Err(MediaAccessError::Forbidden);
    }

    Err(MediaAccessError::NotFound)
}

/// Builds an HTTP response (`200 OK` or `206 Partial Content`) for a media asset request.
pub fn serve_media_request(
    allowed_roots: &[PathBuf],
    uri_path: &str,
    range_header: Option<&str>,
) -> Response<Vec<u8>> {
    let path = match resolve_confined_media_path(allowed_roots, uri_path) {
        Ok(p) => p,
        Err(MediaAccessError::Forbidden) => {
            return text_response(StatusCode::FORBIDDEN, "Forbidden");
        }
        Err(MediaAccessError::NotFound) => {
            return text_response(StatusCode::NOT_FOUND, "Not Found");
        }
        Err(MediaAccessError::Io) => {
            return text_response(StatusCode::INTERNAL_SERVER_ERROR, "I/O Error");
        }
    };

    let Ok(mut file) = File::open(&path) else {
        return text_response(StatusCode::NOT_FOUND, "Not Found");
    };
    let Ok(meta) = file.metadata() else {
        return text_response(StatusCode::INTERNAL_SERVER_ERROR, "Metadata Error");
    };
    let file_len = meta.len();
    let mime = mime_for_path(&path);

    if let Some(range_val) = range_header {
        let Some((start, end)) = parse_byte_range(range_val, file_len) else {
            return Response::builder()
                .status(StatusCode::RANGE_NOT_SATISFIABLE)
                .header(header::CONTENT_RANGE, format!("bytes */{file_len}"))
                .body(Vec::new())
                .unwrap();
        };
        let chunk_len = (end - start + 1) as usize;
        let mut buf = vec![0u8; chunk_len];
        if file.seek(SeekFrom::Start(start)).is_err() || file.read_exact(&mut buf).is_err() {
            return text_response(StatusCode::INTERNAL_SERVER_ERROR, "Read Error");
        }
        return Response::builder()
            .status(StatusCode::PARTIAL_CONTENT)
            .header(header::CONTENT_TYPE, mime)
            .header(header::ACCEPT_RANGES, "bytes")
            .header(header::CONTENT_LENGTH, chunk_len.to_string())
            .header(
                header::CONTENT_RANGE,
                format!("bytes {start}-{end}/{file_len}"),
            )
            .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
            .body(buf)
            .unwrap();
    }

    let mut body = Vec::with_capacity(file_len as usize);
    if file.read_to_end(&mut body).is_err() {
        return text_response(StatusCode::INTERNAL_SERVER_ERROR, "Read Error");
    }
    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, mime)
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::CONTENT_LENGTH, body.len().to_string())
        .header(header::CACHE_CONTROL, "public, max-age=3600")
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .body(body)
        .unwrap()
}

fn text_response(status: StatusCode, msg: &str) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, "text/plain; charset=utf-8")
        .body(msg.as_bytes().to_vec())
        .unwrap()
}

fn mime_for_path(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .as_deref()
    {
        Some("png") => "image/png",
        Some("jpg" | "jpeg") => "image/jpeg",
        Some("webp") => "image/webp",
        Some("gif") => "image/gif",
        Some("svg") => "image/svg+xml",
        Some("mp4" | "m4v") => "video/mp4",
        Some("webm") => "video/webm",
        Some("mkv") => "video/x-matroska",
        Some("mp3") => "audio/mpeg",
        Some("ogg") => "audio/ogg",
        Some("wav") => "audio/wav",
        Some("flac") => "audio/flac",
        _ => "application/octet-stream",
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn range_streaming_serves_206_and_blocks_path_traversal() {
        let tmp = tempdir().unwrap();
        let media_root = tmp.path().join("media");
        let secret_dir = tmp.path().join("outside");
        std::fs::create_dir_all(media_root.join("SNES").join("Video")).unwrap();
        std::fs::create_dir_all(&secret_dir).unwrap();

        let video = media_root.join("SNES").join("Video").join("chrono.mp4");
        std::fs::write(&video, b"0123456789abcdef").unwrap();
        std::fs::write(secret_dir.join("secret.txt"), b"top-secret").unwrap();

        let roots = vec![media_root.clone()];

        // 206 Partial Content
        let resp = serve_media_request(&roots, "/SNES/Video/chrono.mp4", Some("bytes=4-9"));
        assert_eq!(resp.status(), StatusCode::PARTIAL_CONTENT);
        assert_eq!(resp.body(), b"456789");
        assert_eq!(
            resp.headers().get(header::CONTENT_RANGE).unwrap(),
            "bytes 4-9/16"
        );

        // Path traversal blocked with 403
        let traversal = serve_media_request(&roots, "/../outside/secret.txt", None);
        assert_eq!(traversal.status(), StatusCode::FORBIDDEN);

        // Sibling prefix (`media2`) must NOT match `media` root
        assert!(path_is_within_root(
            Path::new(r"\\?\C:\MegaBox\media\PC\cover.jpg"),
            Path::new(r"C:\MegaBox\media")
        ));
        assert!(!path_is_within_root(
            Path::new(r"\\?\C:\MegaBox\media2\secret.jpg"),
            Path::new(r"C:\MegaBox\media")
        ));
    }
}
