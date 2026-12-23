use std::env;
use std::path::PathBuf;

fn main() {
    println!("cargo:rerun-if-env-changed=BLOODMAGIC_CABI_DIR");
    let target_os = env::var("CARGO_CFG_TARGET_OS").unwrap_or_default();
    if target_os != "macos" && target_os != "linux" {
        return;
    }
    let lib_filename = if target_os == "macos" {
        "libbm_cabi.dylib"
    } else {
        "libbm_cabi.so"
    };
    let manifest_dir = PathBuf::from(env::var("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR"));
    let lib_dir = env::var("BLOODMAGIC_CABI_DIR")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .map(PathBuf::from)
        .or_else(|| {
            [
                manifest_dir.join("../../bm_cabi"),
                manifest_dir.join("../bm_cabi"),
            ]
            .into_iter()
            .find(|p| p.join(lib_filename).is_file())
        });
    if let Some(dir) = lib_dir {
        let canonical = dir.canonicalize().unwrap_or(dir);
        println!("cargo:rustc-link-arg=-Wl,-rpath,{}", canonical.display());
    }
}
