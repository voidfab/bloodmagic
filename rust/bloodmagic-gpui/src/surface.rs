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
    DevTools = sys::BM_WIDGET_DEVTOOLS,
    CanvasPro = sys::BM_WIDGET_CANVAS_PRO,
    Markdown = sys::BM_WIDGET_MARKDOWN,
    Tree = sys::BM_WIDGET_TREE,
    EffectsSummary = sys::BM_WIDGET_EFFECTS_SUMMARY,
}

impl WidgetKind {
    pub const ALL: [WidgetKind; 10] = [
        WidgetKind::Charts,
        WidgetKind::NodeGraph,
        WidgetKind::Optics,
        WidgetKind::Dock,
        WidgetKind::Timeline,
        WidgetKind::DevTools,
        WidgetKind::CanvasPro,
        WidgetKind::Markdown,
        WidgetKind::Tree,
        WidgetKind::EffectsSummary,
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
            sys::BM_WIDGET_DEVTOOLS => Some(Self::DevTools),
            sys::BM_WIDGET_CANVAS_PRO => Some(Self::CanvasPro),
            sys::BM_WIDGET_MARKDOWN => Some(Self::Markdown),
            sys::BM_WIDGET_TREE => Some(Self::Tree),
            sys::BM_WIDGET_EFFECTS_SUMMARY => Some(Self::EffectsSummary),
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
            Self::DevTools => "DevTools",
            Self::CanvasPro => "CanvasPro",
            Self::Markdown => "Markdown",
            Self::Tree => "Tree",
            Self::EffectsSummary => "EffectsSummary",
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
    Obsidian = sys::BM_THEME_OBSIDIAN,
    PaperLight = sys::BM_THEME_PAPER_LIGHT,
    HighContrast = sys::BM_THEME_HIGH_CONTRAST,
    Industrial = sys::BM_THEME_INDUSTRIAL,
}

impl ThemeId {
    fn from_signal(value: i64) -> Self {
        match value.clamp(0, Self::Industrial as i64) {
            1 => Self::PaperLight,
            2 => Self::HighContrast,
            3 => Self::Industrial,
            _ => Self::Obsidian,
        }
    }

    pub const fn as_raw(self) -> u32 {
        self as u32
    }

    pub const fn from_dark_mode(is_dark: bool) -> Self {
        if is_dark {
            Self::Industrial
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

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[repr(u32)]
pub enum SignalId {
    ThemeId = sys::BM_SIGNAL_THEME_ID,
    ParamScalar = sys::BM_SIGNAL_PARAM_SCALAR,
    DirtyEpoch = sys::BM_SIGNAL_DIRTY_EPOCH,
    SelectedIndex = sys::BM_SIGNAL_SELECTED_INDEX,
    DerivedSummary = sys::BM_SIGNAL_DERIVED_SUMMARY,
}

impl SignalId {
    pub const ALL: [SignalId; 5] = [
        Self::ThemeId,
        Self::ParamScalar,
        Self::DirtyEpoch,
        Self::SelectedIndex,
        Self::DerivedSummary,
    ];

    pub const fn as_raw(self) -> u32 {
        self as u32
    }

    pub const fn from_raw(raw: u32) -> Option<Self> {
        match raw {
            sys::BM_SIGNAL_THEME_ID => Some(Self::ThemeId),
            sys::BM_SIGNAL_PARAM_SCALAR => Some(Self::ParamScalar),
            sys::BM_SIGNAL_DIRTY_EPOCH => Some(Self::DirtyEpoch),
            sys::BM_SIGNAL_SELECTED_INDEX => Some(Self::SelectedIndex),
            sys::BM_SIGNAL_DERIVED_SUMMARY => Some(Self::DerivedSummary),
            _ => None,
        }
    }

    pub const fn is_read_only(self) -> bool {
        matches!(self, Self::DerivedSummary)
    }

    pub const fn name(self) -> &'static str {
        match self {
            Self::ThemeId => "theme_id",
            Self::ParamScalar => "param_scalar",
            Self::DirtyEpoch => "dirty_epoch",
            Self::SelectedIndex => "selected_index",
            Self::DerivedSummary => "derived_summary",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[repr(u32)]
pub enum SignalSource {
    Host = sys::BM_SIGNAL_SRC_HOST,
    Blood = sys::BM_SIGNAL_SRC_BLOOD,
    Derived = sys::BM_SIGNAL_SRC_DERIVED,
}

impl SignalSource {
    pub const fn from_raw(raw: u32) -> Option<Self> {
        match raw {
            sys::BM_SIGNAL_SRC_HOST => Some(Self::Host),
            sys::BM_SIGNAL_SRC_BLOOD => Some(Self::Blood),
            sys::BM_SIGNAL_SRC_DERIVED => Some(Self::Derived),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SignalEvent {
    pub signal_id: SignalId,
    pub source: SignalSource,
    pub value: i64,
    pub epoch: u64,
}

/// Host-side cache mirroring a surface's `bm_signals` reactive graph for bidirectional sync.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SignalBinding {
    values: [i64; sys::BM_SIGNAL_COUNT as usize],
    last_epoch: u64,
}

impl Default for SignalBinding {
    fn default() -> Self {
        Self {
            values: [0, 100, 0, 0, 100],
            last_epoch: 0,
        }
    }
}

impl SignalBinding {
    pub fn from_surface(surface: &BloodSurface) -> Result<Self, BmError> {
        let mut binding = Self::default();
        for id in SignalId::ALL {
            binding.values[id.as_raw() as usize] = surface.get_signal(id)?;
        }
        Ok(binding)
    }

    pub const fn value(&self, id: SignalId) -> i64 {
        self.values[id.as_raw() as usize]
    }

    pub const fn last_epoch(&self) -> u64 {
        self.last_epoch
    }

    pub fn push_host(&mut self, surface: &mut BloodSurface, id: SignalId, value: i64) -> Result<(), BmError> {
        surface.set_signal(id, value)?;
        self.values[id.as_raw() as usize] = surface.get_signal(id)?;
        self.values[SignalId::DerivedSummary.as_raw() as usize] =
            surface.get_signal(SignalId::DerivedSummary)?;
        Ok(())
    }

    pub fn pull_events(&mut self, surface: &mut BloodSurface) -> Result<Vec<SignalEvent>, BmError> {
        let events = surface.poll_signal_events()?;
        for ev in &events {
            self.values[ev.signal_id.as_raw() as usize] = ev.value;
            self.last_epoch = self.last_epoch.max(ev.epoch);
        }
        Ok(events)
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
                write!(
                    f,
                    "bm_cabi ABI mismatch: v{expected} required by bloodmagic-gpui, got v{actual} from libbm_cabi"
                )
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

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct IOSurfaceInfo {
    pub iosurface_id: u32,
    pub iosurface_bytes_per_row: u32,
    pub mtl_texture_ptr: *const c_void,
    pub width: u32,
    pub height: u32,
    pub skip_readback: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct IOSurfaceFrame {
    pub iosurface_id: u32,
    pub iosurface_bytes_per_row: u32,
    pub mtl_texture_ptr: *const c_void,
    pub width: u32,
    pub height: u32,
    pub dirty: bool,
    pub gpu_us: u32,
    pub heap_allocs: u64,
}

#[derive(Debug)]
pub struct FrameSnapshot<'a> {
    pixels_bgra: &'a [u8],
    width: u32,
    height: u32,
    stride_bytes: u32,
    iosurface_id: u32,
    mtl_texture_ptr: *const c_void,
    dirty: bool,
    skip_readback: bool,
    gpu_us: u32,
    heap_allocs: u64,
    _owner: PhantomData<&'a mut BloodSurface>,
}

impl<'a> FrameSnapshot<'a> {
    pub fn pixels_bgra(&self) -> &'a [u8] {
        self.pixels_bgra
    }

    pub const fn skip_readback(&self) -> bool {
        self.skip_readback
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

    /// Return tightly packed RGBA pixels, or an empty buffer when readback is disabled.
    pub fn to_rgba_vec(&self) -> Vec<u8> {
        let mut out = self.to_bgra_tight_vec();
        for pixel in out.chunks_mut(4) {
            pixel.swap(0, 2);
        }
        out
    }

    /// Return tightly packed BGRA pixels, or an empty buffer when readback is disabled.
    pub fn to_bgra_tight_vec(&self) -> Vec<u8> {
        if self.pixels_bgra.is_empty() {
            return Vec::new();
        }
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
    skip_readback: bool,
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
            theme: ThemeId::Industrial,
            skip_readback: false,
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
            if keycode == u32::from(b't') || keycode == u32::from(b'T') {
                self.theme = ThemeId::from_signal(self.get_signal_unlocked(SignalId::ThemeId)?);
            }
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

    pub const fn skip_cpu_readback(&self) -> bool {
        self.skip_readback
    }

    pub fn set_skip_cpu_readback(&mut self, skip: bool) -> Result<(), BmError> {
        let _g = lock_ffi();
        let rc = unsafe { sys::bm_surface_set_skip_readback(self.handle, u32::from(skip)) };
        if rc == sys::BM_OK {
            self.skip_readback = skip;
            Ok(())
        } else {
            Err(BmError::from_code(rc))
        }
    }

    pub fn iosurface_info(&self) -> Result<IOSurfaceInfo, BmError> {
        let mut info = sys::BmIOSurfaceInfo::default();
        let _g = lock_ffi();
        let rc = unsafe { sys::bm_surface_iosurface_info(self.handle, &mut info) };
        if rc != sys::BM_OK {
            return Err(BmError::from_code(rc));
        }
        Ok(IOSurfaceInfo {
            iosurface_id: info.iosurface_id,
            iosurface_bytes_per_row: info.iosurface_bytes_per_row,
            mtl_texture_ptr: info.mtl_texture_ptr,
            width: info.width,
            height: info.height,
            skip_readback: info.skip_readback != 0,
        })
    }

    pub fn mtl_texture_ptr(&self) -> Result<*const c_void, BmError> {
        let mut ptr: *const c_void = core::ptr::null();
        let _g = lock_ffi();
        let rc = unsafe { sys::bm_surface_get_mtl_texture(self.handle, &mut ptr) };
        if rc == sys::BM_OK {
            Ok(ptr)
        } else {
            Err(BmError::from_code(rc))
        }
    }

    pub fn iosurface_ref(&self) -> Result<*const c_void, BmError> {
        let mut ptr: *const c_void = core::ptr::null();
        let _g = lock_ffi();
        let rc = unsafe { sys::bm_surface_get_iosurface_ref(self.handle, &mut ptr) };
        if rc == sys::BM_OK {
            Ok(ptr)
        } else {
            Err(BmError::from_code(rc))
        }
    }

    pub fn zero_copy_active(&self) -> Result<bool, BmError> {
        let mut tex: *const c_void = core::ptr::null();
        let mut surf: *const c_void = core::ptr::null();
        let _g = lock_ffi();
        let rc_t = unsafe { sys::bm_surface_get_mtl_texture(self.handle, &mut tex) };
        if rc_t != sys::BM_OK {
            return Err(BmError::from_code(rc_t));
        }
        let rc_s = unsafe { sys::bm_surface_get_iosurface_ref(self.handle, &mut surf) };
        if rc_s != sys::BM_OK {
            return Err(BmError::from_code(rc_s));
        }
        Ok(!tex.is_null() && !surf.is_null())
    }

    pub fn set_signal(&mut self, id: SignalId, val: i64) -> Result<(), BmError> {
        let _g = lock_ffi();
        let rc = unsafe { sys::bm_surface_sync_signal(self.handle, id.as_raw(), val) };
        if rc != sys::BM_OK {
            return Err(BmError::from_code(rc));
        }
        if id == SignalId::ThemeId {
            self.theme = ThemeId::from_signal(val);
        }
        Ok(())
    }

    pub fn get_signal(&self, id: SignalId) -> Result<i64, BmError> {
        let mut val: i64 = 0;
        let _g = lock_ffi();
        let rc = unsafe { sys::bm_surface_get_signal(self.handle, id.as_raw(), &mut val) };
        if rc == sys::BM_OK {
            Ok(val)
        } else {
            Err(BmError::from_code(rc))
        }
    }

    pub fn poll_signal_events(&mut self) -> Result<Vec<SignalEvent>, BmError> {
        let _g = lock_ffi();
        let mut pending: u32 = 0;
        let peek_rc = unsafe {
            sys::bm_surface_poll_signal_events(self.handle, core::ptr::null_mut(), 0, &mut pending)
        };
        if peek_rc != sys::BM_OK {
            return Err(BmError::from_code(peek_rc));
        }
        if pending == 0 {
            return Ok(Vec::new());
        }
        let mut raw = vec![sys::BmSignalEvent::default(); pending as usize];
        let mut drained: u32 = 0;
        let rc = unsafe {
            sys::bm_surface_poll_signal_events(
                self.handle,
                raw.as_mut_ptr(),
                pending,
                &mut drained,
            )
        };
        if rc != sys::BM_OK {
            return Err(BmError::from_code(rc));
        }
        raw.truncate(drained as usize);
        let mut out = Vec::with_capacity(raw.len());
        for ev in raw {
            if let (Some(signal_id), Some(source)) = (
                SignalId::from_raw(ev.signal_id),
                SignalSource::from_raw(ev.source),
            ) {
                out.push(SignalEvent {
                    signal_id,
                    source,
                    value: ev.value,
                    epoch: ev.epoch,
                });
            }
        }
        Ok(out)
    }

    pub fn render_iosurface_only(&mut self, dt_ms: f32) -> Result<IOSurfaceFrame, BmError> {
        if !dt_ms.is_finite() || dt_ms < 0.0 {
            return Err(BmError::InvalidArg);
        }
        let prev = self.skip_readback;
        if !prev {
            self.set_skip_cpu_readback(true)?;
        }
        let res = (|| {
            let mut frame = sys::BmFrameView::default();
            let mut info = sys::BmIOSurfaceInfo::default();
            let _g = lock_ffi();
            let rc = unsafe { sys::bm_surface_step_and_render(self.handle, dt_ms, &mut frame) };
            if rc != sys::BM_OK {
                return Err(BmError::from_code(rc));
            }
            let irc = unsafe { sys::bm_surface_iosurface_info(self.handle, &mut info) };
            if irc != sys::BM_OK {
                return Err(BmError::from_code(irc));
            }
            if info.iosurface_id == 0
                || info.mtl_texture_ptr.is_null()
                || info.iosurface_bytes_per_row < info.width.checked_mul(4).ok_or(BmError::Gpu)?
            {
                return Err(BmError::Gpu);
            }
            Ok(IOSurfaceFrame {
                iosurface_id: info.iosurface_id,
                iosurface_bytes_per_row: info.iosurface_bytes_per_row,
                mtl_texture_ptr: info.mtl_texture_ptr,
                width: info.width,
                height: info.height,
                dirty: frame.dirty != 0,
                gpu_us: frame.gpu_us,
                heap_allocs: frame.heap_allocs,
            })
        })();
        if !prev {
            let _ = self.set_skip_cpu_readback(false);
        }
        res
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
        if frame.width == 0 || frame.height == 0 || frame.stride_bytes < min_stride {
            return Err(BmError::Gpu);
        }
        let pixels_bgra: &[u8] = if self.skip_readback {
            &[]
        } else {
            if frame.pixels_bgra.is_null() {
                return Err(BmError::Gpu);
            }
            let total_bytes = (frame.stride_bytes as usize)
                .checked_mul(frame.height as usize)
                .ok_or(BmError::Gpu)?;
            // SAFETY: pixels_bgra points into this surface's owned Metal output buffer,
            // which stays alive and unmutated while FrameSnapshot borrows &mut self.
            unsafe { core::slice::from_raw_parts(frame.pixels_bgra, total_bytes) }
        };
        Ok(FrameSnapshot {
            pixels_bgra,
            width: frame.width,
            height: frame.height,
            stride_bytes: frame.stride_bytes,
            iosurface_id: frame.iosurface_id,
            mtl_texture_ptr: frame.mtl_texture_ptr,
            dirty: frame.dirty != 0,
            skip_readback: self.skip_readback,
            gpu_us: frame.gpu_us,
            heap_allocs: frame.heap_allocs,
            _owner: PhantomData,
        })
    }

    pub fn driver_snapshot_json(&self) -> Result<String, BmError> {
        let _g = lock_ffi();
        read_cabi_utf8(|ptr, cap, out_len| unsafe {
            sys::bm_driver_snapshot_json(self.handle, ptr, cap, out_len)
        })
    }

    pub fn driver_compact_snapshot(&self) -> Result<String, BmError> {
        let _g = lock_ffi();
        read_cabi_utf8(|ptr, cap, out_len| unsafe {
            sys::bm_driver_compact_snapshot(self.handle, ptr, cap, out_len)
        })
    }

    pub fn driver_exec_json(&mut self, cmd_json: &str) -> Result<String, BmError> {
        let bytes = cmd_json.as_bytes();
        if bytes.is_empty() || bytes.len() > 65_536 {
            return Err(BmError::InvalidArg);
        }
        let cmd_len = u32::try_from(bytes.len()).map_err(|_| BmError::InvalidArg)?;
        let _g = lock_ffi();
        let out = read_cabi_utf8_with_init(4096, |ptr, cap, out_len| unsafe {
            sys::bm_driver_exec_json(self.handle, bytes.as_ptr(), cmd_len, ptr, cap, out_len)
        })?;
        if let Ok(th) = self.get_signal_unlocked(SignalId::ThemeId) {
            self.theme = ThemeId::from_signal(th);
        }
        Ok(out)
    }

    fn get_signal_unlocked(&self, id: SignalId) -> Result<i64, BmError> {
        let mut val: i64 = 0;
        let rc = unsafe { sys::bm_surface_get_signal(self.handle, id.as_raw(), &mut val) };
        if rc == sys::BM_OK {
            Ok(val)
        } else {
            Err(BmError::from_code(rc))
        }
    }
}

const MAX_DRIVER_OUTPUT_BYTES: u32 = 16 * 1024 * 1024;

fn read_cabi_utf8_with_init<F>(init_cap: u32, mut call: F) -> Result<String, BmError>
where
    F: FnMut(*mut u8, u32, *mut u32) -> i32,
{
    let mut cap = if init_cap == 0 { 0 } else { init_cap.min(MAX_DRIVER_OUTPUT_BYTES) };
    if cap == 0 {
        let mut needed: u32 = 0;
        let rc = call(core::ptr::null_mut(), 0, &mut needed);
        if rc != sys::BM_OK {
            return Err(BmError::from_code(rc));
        }
        if needed == 0 {
            return Ok(String::new());
        }
        if needed > MAX_DRIVER_OUTPUT_BYTES {
            return Err(BmError::Capacity);
        }
        cap = needed;
    }
    for _ in 0..2 {
        let mut buf = vec![0u8; cap as usize];
        let mut written: u32 = 0;
        let rc = call(buf.as_mut_ptr(), cap, &mut written);
        if rc == sys::BM_OK {
            let n = usize::min(written as usize, buf.len());
            buf.truncate(n);
            return String::from_utf8(buf).map_err(|_| BmError::InvalidArg);
        }
        if rc == sys::BM_ERR_CAPACITY && written > cap && written <= MAX_DRIVER_OUTPUT_BYTES {
            cap = written;
            continue;
        }
        return Err(BmError::from_code(rc));
    }
    Err(BmError::Capacity)
}

fn read_cabi_utf8<F>(call: F) -> Result<String, BmError>
where
    F: FnMut(*mut u8, u32, *mut u32) -> i32,
{
    read_cabi_utf8_with_init(0, call)
}

pub fn driver_mcp_schema_json() -> Result<String, BmError> {
    let _g = lock_ffi();
    read_cabi_utf8(|ptr, cap, out_len| unsafe { sys::bm_driver_mcp_schema_json(ptr, cap, out_len) })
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
