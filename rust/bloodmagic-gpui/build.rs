use std::env;
use std::path::PathBuf;

fn main() {
    println!("cargo:rerun-if-env-changed=BLOODMAGIC_CABI_DIR");

    let target_os = env::var("CARGO_CFG_TARGET_OS").unwrap_or_default();
    let lib_filename = if target_os == "macos" {
        "libbm_cabi.dylib"
    } else {
        "libbm_cabi.so"
    };

    let manifest_dir = PathBuf::from(env::var("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR"));
    let lib_dir = if let Ok(dir) = env::var("BLOODMAGIC_CABI_DIR") {
        let trimmed = dir.trim();
        if trimmed.is_empty() {
            panic!("BLOODMAGIC_CABI_DIR is set but empty");
        }
        PathBuf::from(trimmed)
    } else {
        let candidates = [
            manifest_dir.join("../../libs/ffi/bm_cabi"),
            manifest_dir.join("../../bm_cabi"),
            manifest_dir.join("../bm_cabi"),
            manifest_dir.join("../../cabi"),
        ];
        candidates
            .into_iter()
            .find(|p| p.join(lib_filename).is_file())
            .unwrap_or_else(|| {
                panic!(
                    "Could not locate {lib_filename}. Set BLOODMAGIC_CABI_DIR to the directory containing {lib_filename}."
                )
            })
    };

    let lib_path = lib_dir.join(lib_filename);
    if !lib_path.is_file() {
        panic!(
            "Expected {} at {} (from BLOODMAGIC_CABI_DIR or relative search)",
            lib_filename,
            lib_path.display()
        );
    }

    let canonical_dir = lib_dir.canonicalize().unwrap_or(lib_dir);
    println!("cargo:rerun-if-changed={}", canonical_dir.join(lib_filename).display());
    println!("cargo:rustc-link-search=native={}", canonical_dir.display());
    println!("cargo:rustc-link-lib=dylib=bm_cabi");
    if target_os == "macos" || target_os == "linux" {
        println!("cargo:rustc-link-arg=-Wl,-rpath,{}", canonical_dir.display());
    }
}
