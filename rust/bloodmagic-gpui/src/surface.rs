use core::ffi::c_void;
use core::fmt;
use core::marker::PhantomData;
use core::ops::{BitAnd, BitOr, BitOrAssign};
use std::sync::Mutex;

use crate::sys;

pub const MAX_SURFACE_DIM: u32 = 8192;
pub const MAX_SURFACE_SCALE: f32 = 8.0;

// Serializes FFI access to the C-ABI static surface slot table and global alloc counter.
static FFI_GUARD: Mutex<()> = Mutex::new(());

fn lock_ffi() -> std::sync::MutexGuard<'static, ()> {
    FFI_GUARD.lock().unwrap_or_else(|e| e.into_inner())
}

pub fn abi_version() -> u32 {
    let _g = lock_ffi();
    unsafe { sys::bm_abi_version() }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[repr(u32)]
pub enum WidgetKind {
    Charts = sys::BM_WIDGET_CHARTS,
    NodeGraph = sys::BM_WIDGET_NODEGRAPH,
    Optics = sys::BM_WIDGET_OPTICS,
    Dock = sys::BM_WIDGET_DOCK,
    Timeline = sys::BM_WIDGET_TIMELINE,
}

impl WidgetKind {
    pub const ALL: [WidgetKind; 5] = [
        WidgetKind::Charts,
        WidgetKind::NodeGraph,
        WidgetKind::Optics,
        WidgetKind::Dock,
        WidgetKind::Timeline,
    ];

    pub const fn as_raw(self) -> u32 {
        self as u32
    }

    pub const fn from_raw(raw: u32) -> Option<Self> {
        match raw {
            sys::BM_WIDGET_CHARTS => Some(Self::Charts),
            sys::BM_WIDGET_NODEGRAPH => Some(Self::NodeGraph),
            sys::BM_WIDGET_OPTICS => Some(Self::Optics),
            sys::BM_WIDGET_DOCK => Some(Self::Dock),
            sys::BM_WIDGET_TIMELINE => Some(Self::Timeline),
            _ => None,
        }
    }

    pub const fn name(self) -> &'static str {
        match self {
            Self::Charts => "Charts",
            Self::NodeGraph => "NodeGraph",
            Self::Optics => "Optics",
            Self::Dock => "Dock",
            Self::Timeline => "Timeline",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[repr(u32)]
pub enum PointerKind {
    Move = sys::BM_POINTER_MOVE,
    Down = sys::BM_POINTER_DOWN,
    Up = sys::BM_POINTER_UP,
}

impl PointerKind {
    pub const fn as_raw(self) -> u32 {
        self as u32
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[repr(u32)]
pub enum ThemeId {
    Obsidian = 0,
    PaperLight = 1,
    HighContrast = 2,
}

impl ThemeId {
    pub const fn as_raw(self) -> u32 {
        self as u32
    }

    pub const fn from_dark_mode(is_dark: bool) -> Self {
        if is_dark {
            Self::Obsidian
        } else {
            Self::PaperLight
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Default)]
pub struct Modifiers(u32);

impl Modifiers {
    pub const NONE: Self = Self(0);
    pub const SHIFT: Self = Self(sys::BM_MOD_SHIFT);
    pub const CTRL: Self = Self(sys::BM_MOD_CTRL);
    pub const ALT: Self = Self(sys::BM_MOD_ALT);
    pub const META: Self = Self(sys::BM_MOD_META);
    const ALL_MASK: u32 =
        sys::BM_MOD_SHIFT | sys::BM_MOD_CTRL | sys::BM_MOD_ALT | sys::BM_MOD_META;

    pub const fn from_bits_truncate(bits: u32) -> Self {
        Self(bits & Self::ALL_MASK)
    }

    pub const fn bits(self) -> u32 {
        self.0
    }

    pub const fn is_empty(self) -> bool {
        self.0 == 0
    }

    pub const fn contains(self, other: Self) -> bool {
        (self.0 & other.0) == other.0
    }
}

impl BitOr for Modifiers {
    type Output = Self;
    fn bitor(self, rhs: Self) -> Self::Output {
        Self(self.0 | rhs.0)
    }
}

impl BitOrAssign for Modifiers {
    fn bitor_assign(&mut self, rhs: Self) {
        self.0 |= rhs.0;
    }
}

impl BitAnd for Modifiers {
    type Output = Self;
    fn bitand(self, rhs: Self) -> Self::Output {
        Self(self.0 & rhs.0)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BmError {
    AbiMismatch { expected: u32, actual: u32 },
    InvalidHandle,
    InvalidArg,
    Gpu,
    Capacity,
    NullOut,
    CreateFailed,
    Unknown(i32),
}

impl BmError {
    fn from_code(rc: i32) -> Self {
        match rc {
            sys::BM_ERR_INVALID_HANDLE => Self::InvalidHandle,
            sys::BM_ERR_INVALID_ARG => Self::InvalidArg,
            sys::BM_ERR_GPU => Self::Gpu,
            sys::BM_ERR_CAPACITY => Self::Capacity,
            sys::BM_ERR_NULL_OUT => Self::NullOut,
            other => Self::Unknown(other),
        }
    }
}

impl fmt::Display for BmError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match *self {
            Self::AbiMismatch { expected, actual } => {
                write!(f, "bm_cabi ABI mismatch: expected {expected}, got {actual}")
            }
            Self::InvalidHandle => write!(f, "invalid surface handle"),
            Self::InvalidArg => write!(f, "invalid argument"),
            Self::Gpu => write!(f, "Metal GPU error"),
            Self::Capacity => write!(f, "surface slot capacity exhausted"),
            Self::NullOut => write!(f, "null output frame pointer"),
            Self::CreateFailed => write!(f, "failed to create Metal widget surface"),
            Self::Unknown(code) => write!(f, "unknown bm_cabi error code {code}"),
        }
    }
}

impl std::error::Error for BmError {}

#[derive(Debug)]
pub struct FrameSnapshot<'a> {
    pixels_bgra: &'a [u8],
    width: u32,
    height: u32,
    stride_bytes: u32,
    iosurface_id: u32,
    mtl_texture_ptr: *const c_void,
    dirty: bool,
    gpu_us: u32,
    heap_allocs: u64,
    _owner: PhantomData<&'a mut BloodSurface>,
}

impl<'a> FrameSnapshot<'a> {
    pub fn pixels_bgra(&self) -> &'a [u8] {
        self.pixels_bgra
    }

    pub const fn width(&self) -> u32 {
        self.width
    }

    pub const fn height(&self) -> u32 {
        self.height
    }

    pub const fn stride_bytes(&self) -> u32 {
        self.stride_bytes
    }

    pub const fn iosurface_id(&self) -> u32 {
        self.iosurface_id
    }

    pub const fn mtl_texture_ptr(&self) -> *const c_void {
        self.mtl_texture_ptr
    }

    pub const fn dirty(&self) -> bool {
        self.dirty
    }

    pub const fn gpu_us(&self) -> u32 {
        self.gpu_us
    }

    pub const fn heap_allocs(&self) -> u64 {
        self.heap_allocs
    }

    pub fn to_rgba_vec(&self) -> Vec<u8> {
        let w = self.width as usize;
        let h = self.height as usize;
        let stride = self.stride_bytes as usize;
        let row_bytes = w.saturating_mul(4);
        let mut out = vec![0u8; row_bytes.saturating_mul(h)];
        for y in 0..h {
            let src_row = &self.pixels_bgra[y * stride..y * stride + row_bytes];
            let dst_row = &mut out[y * row_bytes..(y + 1) * row_bytes];
            for (src, dst) in src_row.chunks_exact(4).zip(dst_row.chunks_exact_mut(4)) {
                dst[0] = src[2];
                dst[1] = src[1];
                dst[2] = src[0];
                dst[3] = src[3];
            }
        }
        out
    }

    pub fn to_bgra_tight_vec(&self) -> Vec<u8> {
        let w = self.width as usize;
        let h = self.height as usize;
        let stride = self.stride_bytes as usize;
        let row_bytes = w.saturating_mul(4);
        if stride == row_bytes {
            return self.pixels_bgra[..row_bytes * h].to_vec();
        }
        let mut out = vec![0u8; row_bytes.saturating_mul(h)];
        for y in 0..h {
            let src_row = &self.pixels_bgra[y * stride..y * stride + row_bytes];
            let dst_row = &mut out[y * row_bytes..(y + 1) * row_bytes];
            dst_row.copy_from_slice(src_row);
        }
        out
    }
}

fn validate_dims(width: u32, height: u32, scale: f32) -> Result<(), BmError> {
    if width == 0
        || height == 0
        || width > MAX_SURFACE_DIM
        || height > MAX_SURFACE_DIM
        || !scale.is_finite()
        || scale <= 0.0
        || scale > MAX_SURFACE_SCALE
    {
        return Err(BmError::InvalidArg);
    }
    Ok(())
}

pub struct BloodSurface {
    handle: u64,
    kind: WidgetKind,
    width: u32,
    height: u32,
    scale: f32,
    theme: ThemeId,
}

// Safe because all FFI mutations to the global C slot table are serialized via FFI_GUARD,
// and each BloodSurface uniquely owns its handle and Metal backing buffers.
unsafe impl Send for BloodSurface {}

impl BloodSurface {
    pub fn new(kind: WidgetKind, width: u32, height: u32, scale: f32) -> Result<Self, BmError> {
        validate_dims(width, height, scale)?;
        let _g = lock_ffi();
        let actual = unsafe { sys::bm_abi_version() };
        if actual != sys::BM_ABI_VERSION {
            return Err(BmError::AbiMismatch {
                expected: sys::BM_ABI_VERSION,
                actual,
            });
        }
        let handle = unsafe { sys::bm_surface_create(kind.as_raw(), width, height, scale) };
        if handle == 0 {
            return Err(BmError::CreateFailed);
        }
        Ok(Self {
            handle,
            kind,
            width,
            height,
            scale,
            theme: ThemeId::Obsidian,
        })
    }

    pub const fn kind(&self) -> WidgetKind {
        self.kind
    }

    pub const fn width(&self) -> u32 {
        self.width
    }

    pub const fn height(&self) -> u32 {
        self.height
    }

    pub const fn scale(&self) -> f32 {
        self.scale
    }

    pub const fn theme(&self) -> ThemeId {
        self.theme
    }

    pub const fn raw_handle(&self) -> u64 {
        self.handle
    }

    pub fn resize(&mut self, width: u32, height: u32, scale: f32) -> Result<(), BmError> {
        validate_dims(width, height, scale)?;
        let _g = lock_ffi();
        let rc = unsafe { sys::bm_surface_resize(self.handle, width, height, scale) };
        if rc == sys::BM_OK {
            self.width = width;
            self.height = height;
            self.scale = scale;
            Ok(())
        } else {
            Err(BmError::from_code(rc))
        }
    }

    pub fn pointer(
        &mut self,
        kind: PointerKind,
        x: f32,
        y: f32,
        mods: Modifiers,
    ) -> Result<(), BmError> {
        if !x.is_finite() || !y.is_finite() {
            return Err(BmError::InvalidArg);
        }
        let _g = lock_ffi();
        let rc = unsafe { sys::bm_surface_pointer(self.handle, kind.as_raw(), x, y, mods.bits()) };
        if rc == sys::BM_OK {
            Ok(())
        } else {
            Err(BmError::from_code(rc))
        }
    }

    pub fn scroll(&mut self, dx: f32, dy: f32) -> Result<(), BmError> {
        if !dx.is_finite() || !dy.is_finite() {
            return Err(BmError::InvalidArg);
        }
        let _g = lock_ffi();
        let rc = unsafe { sys::bm_surface_scroll(self.handle, dx, dy) };
        if rc == sys::BM_OK {
            Ok(())
        } else {
            Err(BmError::from_code(rc))
        }
    }

    pub fn key(&mut self, keycode: u32, mods: Modifiers) -> Result<(), BmError> {
        let _g = lock_ffi();
        let rc = unsafe { sys::bm_surface_key(self.handle, keycode, mods.bits()) };
        if rc == sys::BM_OK {
            Ok(())
        } else {
            Err(BmError::from_code(rc))
        }
    }

    pub fn set_theme(&mut self, theme: ThemeId) -> Result<(), BmError> {
        let _g = lock_ffi();
        let rc = unsafe { sys::bm_surface_set_theme(self.handle, theme.as_raw()) };
        if rc == sys::BM_OK {
            self.theme = theme;
            Ok(())
        } else {
            Err(BmError::from_code(rc))
        }
    }

    pub fn step_and_render(&mut self, dt_ms: f32) -> Result<FrameSnapshot<'_>, BmError> {
        if !dt_ms.is_finite() || dt_ms < 0.0 {
            return Err(BmError::InvalidArg);
        }
        let mut frame = sys::BmFrameView::default();
        let rc = {
            let _g = lock_ffi();
            unsafe { sys::bm_surface_step_and_render(self.handle, dt_ms, &mut frame) }
        };
        if rc != sys::BM_OK {
            return Err(BmError::from_code(rc));
        }

        let min_stride = frame
            .width
            .checked_mul(4)
            .ok_or(BmError::Gpu)?;
        if frame.pixels_bgra.is_null()
            || frame.width == 0
            || frame.height == 0
            || frame.stride_bytes < min_stride
        {
            return Err(BmError::Gpu);
        }
        let total_bytes = (frame.stride_bytes as usize)
            .checked_mul(frame.height as usize)
            .ok_or(BmError::Gpu)?;

        // SAFETY: pixels_bgra points into this surface's owned Metal output buffer,
        // which stays alive and unmutated while FrameSnapshot borrows &mut self.
        let pixels_bgra = unsafe { core::slice::from_raw_parts(frame.pixels_bgra, total_bytes) };
        Ok(FrameSnapshot {
            pixels_bgra,
            width: frame.width,
            height: frame.height,
            stride_bytes: frame.stride_bytes,
            iosurface_id: frame.iosurface_id,
            mtl_texture_ptr: frame.mtl_texture_ptr,
            dirty: frame.dirty != 0,
            gpu_us: frame.gpu_us,
            heap_allocs: frame.heap_allocs,
            _owner: PhantomData,
        })
    }
}

impl Drop for BloodSurface {
    fn drop(&mut self) {
        if self.handle != 0 {
            let _g = lock_ffi();
            let _ = unsafe { sys::bm_surface_destroy(self.handle) };
            self.handle = 0;
        }
    }
}
