use bloodmagic_gpui::ThemeId;
use gpui::{rgba, Rgba};

pub const HEADER_HEIGHT: f32 = 46.0;
pub const TOOLBAR_HEIGHT: f32 = 40.0;
pub const STATUS_HEIGHT: f32 = 34.0;
pub const CHROME_PAD: f32 = 14.0;
pub const PANE_GAP: f32 = 9.0;

pub const FONT_HEADING: &[u8] = include_bytes!("../../../libs/gpu/bm_font/assets/IBMPlexSansCondensed-SemiBold.ttf");
pub const FONT_INTERFACE: &[u8] = include_bytes!("../../../libs/gpu/bm_font/assets/Inter-Medium.ttf");
pub const FONT_READOUT: &[u8] = include_bytes!("../../../libs/gpu/bm_font/assets/JetBrainsMono-Regular.ttf");

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum HostThemeId {
    Industrial,
    Obsidian,
    Phosphor,
    Paper,
}

impl HostThemeId {
    pub const ALL: [HostThemeId; 4] = [Self::Industrial, Self::Obsidian, Self::Paper, Self::Phosphor];

    pub const fn name(self) -> &'static str {
        match self {
            Self::Industrial => "Industrial",
            Self::Obsidian => "Obsidian",
            Self::Phosphor => "Phosphor",
            Self::Paper => "Paper",
        }
    }

    pub const fn next(self) -> Self {
        match self {
            Self::Industrial => Self::Obsidian,
            Self::Obsidian => Self::Paper,
            Self::Paper => Self::Phosphor,
            Self::Phosphor => Self::Industrial,
        }
    }

    pub const fn to_bm_theme(self) -> ThemeId {
        match self {
            Self::Industrial => ThemeId::Industrial,
            Self::Obsidian => ThemeId::Obsidian,
            Self::Phosphor => ThemeId::HighContrast,
            Self::Paper => ThemeId::PaperLight,
        }
    }

    pub const fn from_bm_theme(theme: ThemeId) -> Self {
        match theme {
            ThemeId::Industrial => Self::Industrial,
            ThemeId::Obsidian => Self::Obsidian,
            ThemeId::PaperLight => Self::Paper,
            ThemeId::HighContrast => Self::Phosphor,
        }
    }

    pub const fn palette(self) -> HostPalette {
        match self {
            Self::Industrial => HostPalette {
                bg_canvas: 0x050607,
                bg_chrome: 0x090B0C,
                bg_panel: 0x0E1012,

                bg_active: 0x1B1E21,
                border: 0x303539,

                text_primary: 0xF3F2EB,
                text_muted: 0x9DA7AA,
                accent: 0xFF713D,
                ok: 0x9BD8B2,
            },
            Self::Obsidian => HostPalette {
                bg_canvas: 0x0B0E14,
                bg_chrome: 0x111620,
                bg_panel: 0x161D2A,

                bg_active: 0x24344D,
                border: 0x263144,

                text_primary: 0xE6EDF3,
                text_muted: 0x8B98AB,
                accent: 0x58A6FF,
                ok: 0x3FB950,
            },
            Self::Phosphor => HostPalette {
                bg_canvas: 0x050A07,
                bg_chrome: 0x08130C,
                bg_panel: 0x0B1A10,

                bg_active: 0x173B24,
                border: 0x1E4D2F,

                text_primary: 0xD8FFE5,
                text_muted: 0x76B88E,
                accent: 0x4BFF8F,
                ok: 0x6BFF9E,
            },
            Self::Paper => HostPalette {
                bg_canvas: 0xF3F1EC,
                bg_chrome: 0xFAF9F6,
                bg_panel: 0xFFFFFF,

                bg_active: 0xDCE8FA,
                border: 0xD6D1C7,

                text_primary: 0x1B1F24,
                text_muted: 0x5C6570,
                accent: 0x1E62D0,
                ok: 0x1A7F37,
            },
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct HostPalette {
    pub bg_canvas: u32,
    pub bg_chrome: u32,
    pub bg_panel: u32,

    pub bg_active: u32,
    pub border: u32,

    pub text_primary: u32,
    pub text_muted: u32,
    pub accent: u32,
    pub ok: u32,
}

impl HostPalette {
    pub fn gpui_color(hex: u32) -> Rgba {
        rgba((hex << 8) | 0xFF)
    }

    pub const fn rgba_u8(hex: u32, alpha: u8) -> [u8; 4] {
        [
            ((hex >> 16) & 0xFF) as u8,
            ((hex >> 8) & 0xFF) as u8,
            (hex & 0xFF) as u8,
            alpha,
        ]
    }
}

pub fn format_telemetry(gpu_us: u32, heap_allocs: u64, iosurface_id: u32, scale: f32) -> String {
    let ms = gpu_us as f32 / 1000.0;
    format!("GPU {ms:.2} ms   /   BLOOD ALLOCS {heap_allocs}   /   IOSURFACE {iosurface_id}   /   {scale}x")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn theme_cycle_and_bm_mapping() {
        let mut theme = HostThemeId::Industrial;
        for expected in HostThemeId::ALL {
            assert_eq!(theme, expected);
            assert_eq!(HostThemeId::from_bm_theme(theme.to_bm_theme()), theme);
            theme = theme.next();
        }
        assert_eq!(theme, HostThemeId::Industrial);
        assert_eq!(theme.to_bm_theme().as_raw(), 3);

        assert_eq!(HostThemeId::Obsidian.to_bm_theme(), ThemeId::Obsidian);
        assert_eq!(HostThemeId::Phosphor.to_bm_theme(), ThemeId::HighContrast);
        assert_eq!(HostThemeId::Paper.to_bm_theme(), ThemeId::PaperLight);
    }

    #[test]
    fn palette_hex_helpers_preserve_channels() {
        assert_eq!(HostPalette::rgba_u8(0x58A6FF, 0xCC), [0x58, 0xA6, 0xFF, 0xCC]);
        let col = HostPalette::gpui_color(0x0B0E14);
        assert!((col.a - 1.0).abs() < 1e-4);
        assert!(col.b > col.r);
    }
}
