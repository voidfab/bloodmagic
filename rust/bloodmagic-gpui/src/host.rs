use crate::surface::{
    BloodSurface, BmError, FrameSnapshot, Modifiers, PointerKind, SignalEvent, SignalId, ThemeId,
    WidgetKind, MAX_SURFACE_DIM, MAX_SURFACE_SCALE,
};

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct HostViewport {
    pub logical_width: f32,
    pub logical_height: f32,
    pub scale_factor: f32,
}

impl HostViewport {
    pub fn new(logical_width: f32, logical_height: f32, scale_factor: f32) -> Result<Self, BmError> {
        if !logical_width.is_finite()
            || !logical_height.is_finite()
            || !scale_factor.is_finite()
            || logical_width <= 0.0
            || logical_height <= 0.0
            || scale_factor <= 0.0
            || scale_factor > MAX_SURFACE_SCALE
        {
            return Err(BmError::InvalidArg);
        }
        Ok(Self {
            logical_width,
            logical_height,
            scale_factor,
        })
    }

    pub fn physical_size(self) -> (u32, u32) {
        let pw = (self.logical_width * self.scale_factor).round();
        let ph = (self.logical_height * self.scale_factor).round();
        let w = (pw as u32).clamp(1, MAX_SURFACE_DIM);
        let h = (ph as u32).clamp(1, MAX_SURFACE_DIM);
        (w, h)
    }

    pub fn scale_point(self, logical_x: f32, logical_y: f32) -> (f32, f32) {
        (logical_x * self.scale_factor, logical_y * self.scale_factor)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct FrameTelemetry {
    pub width: u32,
    pub height: u32,
    pub iosurface_id: u32,
    pub dirty: bool,
    pub gpu_us: u32,
    pub heap_allocs: u64,
    pub frame_index: u64,
}

pub trait SurfaceHost {
    fn surface(&self) -> &BloodSurface;
    fn surface_mut(&mut self) -> &mut BloodSurface;
    fn viewport(&self) -> HostViewport;
    fn set_viewport_state(&mut self, viewport: HostViewport);
    fn last_telemetry(&self) -> Option<FrameTelemetry>;
    fn set_last_telemetry(&mut self, telemetry: FrameTelemetry);
    fn needs_redraw(&self) -> bool;
    fn set_needs_redraw(&mut self, dirty: bool);

    fn sync_viewport(
        &mut self,
        logical_width: f32,
        logical_height: f32,
        scale_factor: f32,
    ) -> Result<bool, BmError> {
        let next = HostViewport::new(logical_width, logical_height, scale_factor)?;
        let (pw, ph) = next.physical_size();
        let cur = self.surface();
        let changed =
            cur.width() != pw || cur.height() != ph || (cur.scale() - next.scale_factor).abs() > 1e-4;
        self.set_viewport_state(next);
        if changed {
            self.surface_mut().resize(pw, ph, next.scale_factor)?;
            self.set_needs_redraw(true);
            Ok(true)
        } else {
            Ok(false)
        }
    }

    fn dispatch_logical_pointer(
        &mut self,
        kind: PointerKind,
        logical_x: f32,
        logical_y: f32,
        mods: Modifiers,
    ) -> Result<(), BmError> {
        let (px, py) = self.viewport().scale_point(logical_x, logical_y);
        self.surface_mut().pointer(kind, px, py, mods)?;
        self.set_needs_redraw(true);
        Ok(())
    }

    fn dispatch_scroll(&mut self, dx: f32, dy: f32) -> Result<(), BmError> {
        let scale = self.viewport().scale_factor;
        self.surface_mut().scroll(dx * scale, dy * scale)?;
        self.set_needs_redraw(true);
        Ok(())
    }

    fn dispatch_key(&mut self, keycode: u32, mods: Modifiers) -> Result<(), BmError> {
        self.surface_mut().key(keycode, mods)?;
        self.set_needs_redraw(true);
        Ok(())
    }

    fn sync_gpui_theme(&mut self, is_dark: bool) -> Result<ThemeId, BmError> {
        let target = ThemeId::from_dark_mode(is_dark);
        if self.surface().theme() != target {
            self.surface_mut().set_theme(target)?;
            self.set_needs_redraw(true);
        }
        Ok(target)
    }

    fn set_signal(&mut self, id: SignalId, value: i64) -> Result<(), BmError> {
        self.surface_mut().set_signal(id, value)?;
        self.set_needs_redraw(true);
        Ok(())
    }

    fn get_signal(&self, id: SignalId) -> Result<i64, BmError> {
        self.surface().get_signal(id)
    }

    fn poll_signal_events(&mut self) -> Result<Vec<SignalEvent>, BmError> {
        self.surface_mut().poll_signal_events()
    }

    fn render_frame<R>(
        &mut self,
        dt_ms: f32,
        present: impl FnOnce(&FrameSnapshot<'_>) -> R,
    ) -> Result<R, BmError> {
        let next_idx = self
            .last_telemetry()
            .map_or(1, |t| t.frame_index.saturating_add(1));
        let (telemetry, result) = {
            let snap = self.surface_mut().step_and_render(dt_ms)?;
            let telemetry = FrameTelemetry {
                width: snap.width(),
                height: snap.height(),
                iosurface_id: snap.iosurface_id(),
                dirty: snap.dirty(),
                gpu_us: snap.gpu_us(),
                heap_allocs: snap.heap_allocs(),
                frame_index: next_idx,
            };
            let result = present(&snap);
            (telemetry, result)
        };
        self.set_last_telemetry(telemetry);
        self.set_needs_redraw(false);
        Ok(result)
    }
}

pub struct HeadlessHost {
    surface: BloodSurface,
    viewport: HostViewport,
    last_telemetry: Option<FrameTelemetry>,
    needs_redraw: bool,
}

impl HeadlessHost {
    pub fn new(
        kind: WidgetKind,
        logical_width: f32,
        logical_height: f32,
        scale_factor: f32,
    ) -> Result<Self, BmError> {
        let viewport = HostViewport::new(logical_width, logical_height, scale_factor)?;
        let (pw, ph) = viewport.physical_size();
        let surface = BloodSurface::new(kind, pw, ph, viewport.scale_factor)?;
        Ok(Self {
            surface,
            viewport,
            last_telemetry: None,
            needs_redraw: true,
        })
    }
}

impl SurfaceHost for HeadlessHost {
    fn surface(&self) -> &BloodSurface {
        &self.surface
    }

    fn surface_mut(&mut self) -> &mut BloodSurface {
        &mut self.surface
    }

    fn viewport(&self) -> HostViewport {
        self.viewport
    }

    fn set_viewport_state(&mut self, viewport: HostViewport) {
        self.viewport = viewport;
    }

    fn last_telemetry(&self) -> Option<FrameTelemetry> {
        self.last_telemetry
    }

    fn set_last_telemetry(&mut self, telemetry: FrameTelemetry) {
        self.last_telemetry = Some(telemetry);
    }

    fn needs_redraw(&self) -> bool {
        self.needs_redraw
    }

    fn set_needs_redraw(&mut self, dirty: bool) {
        self.needs_redraw = dirty;
    }
}
