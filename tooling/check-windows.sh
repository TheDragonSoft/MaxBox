#!/usr/bin/env bash
set -euo pipefail

# Cross-check or cross-compile native Windows MSVC binaries (`x86_64-pc-windows-msvc`)
# on `devbox` using `lld-link` + LLVM 18 against the cached MSVC/Windows SDK,
# falling back to `cargo-xwin` automatically if the cache has not been initialized yet.

if [[ -d "/usr/lib/llvm-18/bin" ]]; then
  export PATH="/usr/lib/llvm-18/bin:${PATH}"
fi
export PATH="${HOME}/.local/bin:${HOME}/.cargo/bin:${PATH}"

MODE="${1:-build}"
TARGET="x86_64-pc-windows-msvc"
XWIN_DIR="${XWIN_CACHE_DIR:-${HOME}/.cache/cargo-xwin/xwin}"

CRT_LIB="${XWIN_DIR}/crt/lib/x86_64"
SDK_UM_LIB="${XWIN_DIR}/sdk/lib/um/x86_64"
SDK_UCRT_LIB="${XWIN_DIR}/sdk/lib/ucrt/x86_64"

ensure_frontend_dist() {
  if [[ ! -f "apps/ui/dist/index.html" ]]; then
    if command -v pnpm >/dev/null 2>&1 && [[ -d "apps/ui/node_modules" ]]; then
      echo "==> Building apps/ui frontend bundle before Windows build..."
      pnpm --filter @megabox/ui build
    else
      mkdir -p apps/ui/dist
      printf '<!doctype html><html><body>MegaBox UI</body></html>\n' > apps/ui/dist/index.html
    fi
  fi
}

run_cargo_win() {
  local subcmd="$1"
  shift
  if [[ -f "${SDK_UM_LIB}/kernel32.lib" && -d "${CRT_LIB}" && -d "${SDK_UCRT_LIB}" ]] && command -v lld-link >/dev/null 2>&1; then
    CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_LINKER="lld-link" \
    CC_x86_64_pc_windows_msvc="clang-cl" \
    CXX_x86_64_pc_windows_msvc="clang-cl" \
    AR_x86_64_pc_windows_msvc="llvm-lib" \
    RC_x86_64_pc_windows_msvc="llvm-rc" \
    CFLAGS_x86_64_pc_windows_msvc="-Wno-unused-command-line-argument -fuse-ld=lld-link /imsvc${XWIN_DIR}/crt/include /imsvc${XWIN_DIR}/sdk/include/ucrt /imsvc${XWIN_DIR}/sdk/include/um /imsvc${XWIN_DIR}/sdk/include/shared" \
    CXXFLAGS_x86_64_pc_windows_msvc="-Wno-unused-command-line-argument -fuse-ld=lld-link /imsvc${XWIN_DIR}/crt/include /imsvc${XWIN_DIR}/sdk/include/ucrt /imsvc${XWIN_DIR}/sdk/include/um /imsvc${XWIN_DIR}/sdk/include/shared" \
    CARGO_ENCODED_RUSTFLAGS="-Lnative=${CRT_LIB}$(printf '\x1f')-Lnative=${SDK_UM_LIB}$(printf '\x1f')-Lnative=${SDK_UCRT_LIB}" \
      cargo "${subcmd}" --target "${TARGET}" "$@"
  else
    cargo xwin "${subcmd}" \
      --xwin-arch x86_64 \
      --xwin-version 16 \
      --target "${TARGET}" "$@"
  fi
}

case "${MODE}" in
  check)
    ensure_frontend_dist
    echo "==> Cross-checking MegaBox workspace for ${TARGET}..."
    run_cargo_win check --workspace --all-targets
    run_cargo_win clippy --workspace --all-targets -- -D warnings
    ;;
  build)
    ensure_frontend_dist
    echo "==> Cross-compiling MegaBox debug .exe for ${TARGET}..."
    run_cargo_win build --workspace
    EXE_PATH="${CARGO_TARGET_DIR:-target}/${TARGET}/debug/megabox.exe"
    if [[ -f "${EXE_PATH}" ]]; then
      file "${EXE_PATH}" || ls -lh "${EXE_PATH}"
    fi
    ;;
  release)
    ensure_frontend_dist
    echo "==> Cross-compiling MegaBox release .exe for ${TARGET}..."
    run_cargo_win build --workspace --release
    EXE_PATH="${CARGO_TARGET_DIR:-target}/${TARGET}/release/megabox.exe"
    if [[ -f "${EXE_PATH}" ]]; then
      file "${EXE_PATH}" || ls -lh "${EXE_PATH}"
    fi
    ;;
  *)
    echo "Usage: $0 [check|build|release]" >&2
    exit 1
    ;;
esac
