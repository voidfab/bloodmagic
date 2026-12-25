#include <stdint.h>

static uint8_t g_bm_vision_doc_state[65536] __attribute__((aligned(16)));
static uint8_t g_tbl_ready = 0;

/* Packed read-only lookup tables copied into state[60000..] on first bm_wasm_state_addr():
   +0   (214B): Code-128 patterns (107 x u16 LE)
   +224 (64B) : QR V1..V4 x (L,M,Q,H) -> {total, data, ec_pb, blocks}
   +288 (10B) : EAN-13 L-codes
   +304 (10B) : EAN-13 parity masks
   +320 (16B) : FAST-9 dx (+3 bias)
   +336 (16B) : FAST-9 dy (+3 bias)
   +352 (160B): CV scene rects (4 scenes x 8 rects x 5B: {x0,y0,x1,y1,val}, val=0 ends)
   +512 (128B): Presets (4 domains x 4 presets x 8 bytes)
*/
static const uint16_t k_c128_pat[107] = {
    0x06cc, 0x066c, 0x0666, 0x0498, 0x048c, 0x044c, 0x04c8, 0x04c4, 0x0464, 0x0648,
    0x0644, 0x0624, 0x059c, 0x04dc, 0x04ce, 0x05cc, 0x04ec, 0x04e6, 0x0672, 0x065c,
    0x064e, 0x06e4, 0x0674, 0x076e, 0x074c, 0x072c, 0x0726, 0x0764, 0x0734, 0x0732,
    0x06d8, 0x06c6, 0x0636, 0x0518, 0x0458, 0x0446, 0x0588, 0x0468, 0x0462, 0x0688,
    0x0628, 0x0622, 0x05b8, 0x058e, 0x046e, 0x05d8, 0x05c6, 0x0476, 0x0776, 0x068e,
    0x062e, 0x06e8, 0x06e2, 0x06ee, 0x0758, 0x0746, 0x0716, 0x0768, 0x0762, 0x071a,
    0x077a, 0x0642, 0x078a, 0x0530, 0x050c, 0x04b0, 0x0486, 0x042c, 0x0426, 0x0590,
    0x0584, 0x04d0, 0x04c2, 0x0434, 0x0432, 0x0612, 0x0650, 0x07ba, 0x0614, 0x047a,
    0x053c, 0x04bc, 0x049e, 0x05e4, 0x04f4, 0x04f2, 0x07a4, 0x0794, 0x0792, 0x06de,
    0x06f6, 0x07b6, 0x0578, 0x051e, 0x045e, 0x05e8, 0x05e2, 0x07a8, 0x07a2, 0x05de,
    0x05ee, 0x075e, 0x07ae, 0x0684, 0x0690, 0x069c, 0x18eb
};
static const uint8_t k_qr_tbl[64] = {
    26,19, 7,1, 26,16,10,1, 26,13,13,1, 26, 9,17,1,
    44,34,10,1, 44,28,16,1, 44,22,22,1, 44,16,28,1,
    70,55,15,1, 70,44,26,1, 70,34,18,2, 70,26,22,2,
    100,80,20,1, 100,64,18,2, 100,48,26,2, 100,36,16,4
};
static const uint8_t k_ean_l[10] = {0x0d, 0x19, 0x13, 0x3d, 0x23, 0x31, 0x2f, 0x3b, 0x37, 0x0b};
static const uint8_t k_ean_p[10] = {0x00, 0x0b, 0x0d, 0x0e, 0x13, 0x19, 0x1c, 0x15, 0x16, 0x1a};
static const uint8_t k_fast_dx[16] = {3, 4, 5, 6, 6, 6, 5, 4, 3, 2, 1, 0, 0, 0, 1, 2};
static const uint8_t k_fast_dy[16] = {0, 0, 1, 2, 3, 4, 5, 6, 6, 6, 5, 4, 3, 2, 1, 0};
static const uint8_t k_cv_rects[160] = {
    3,3,11,11,225, 18,4,28,9,210, 23,4,28,15,210, 20,20,27,27,195, 22,22,25,25,24, 6,18,14,26,240, 9,16,11,28,240, 4,21,16,23,240,
    2,2,7,7,230, 14,2,19,7,230, 8,8,13,13,230, 2,14,7,19,230, 14,14,19,19,230, 18,18,29,29,235, 20,20,27,27,18, 22,22,25,25,225,
    4,5,13,14,136, 18,6,27,15,148, 8,20,23,27,142, 0,0,0,0,0, 0,0,0,0,0, 0,0,0,0,0, 0,0,0,0,0, 0,0,0,0,0,
    3,3,7,7,235, 13,3,17,7,235, 23,3,27,7,235, 3,22,7,27,225, 23,22,27,27,225, 11,12,19,19,245, 14,14,16,17,20, 0,0,0,0,0
};
static const uint8_t k_presets[128] = {
    /* CV [G_CV_VIEW..G_CV_FTH = 17..23]: {view, blur, eq, morph, clo, chi, fth, 0} */
    1,0,0,0,28,75,25,0,  1,0,0,0,28,75,20,0,  4,0,1,4,28,75,25,0,  3,0,0,0,28,75,25,0,
    /* QR [G_QR_EC..G_QR_FMT_FL = 41..43]: {ec, inj_err, fmt_fl, 0..} */
    1,0,0,0,0,0,0,0,     0,2,1,0,0,0,0,0,     2,6,2,0,0,0,0,0,     3,8,0,0,0,0,0,0,
    /* PDF [G_PDF_PAGE..G_PDF_FONT = 69..72]: {page, tamper, accent, font, 0..} */
    0,0,0,1,0,0,0,0,     1,0,1,3,0,0,0,0,     0,2,0,1,0,0,0,0,     0,3,2,1,0,0,0,0,
    /* CLR [G_CL_SPACE..G_CL_BG_L = 89..95]: {space, tmop, hue_div2, sat, exp, fg_l, bg_l, 0} */
    0,1,62,98,40,95,6,0, 1,3,4,98,48,12,96,0, 1,2,112,98,52,88,10,0, 0,0,16,72,35,62,38,0
};

uint32_t bm_wasm_state_addr(void) {
    if (!g_tbl_ready) {
        g_tbl_ready = 1;
        uint8_t *t = g_bm_vision_doc_state + 60000;
        for (uint32_t i = 0; i < 107; i++) {
            t[i * 2] = (uint8_t)(k_c128_pat[i] & 0xffu);
            t[i * 2 + 1] = (uint8_t)(k_c128_pat[i] >> 8);
        }
        for (uint32_t i = 0; i < 64; i++) t[224 + i] = k_qr_tbl[i];
        for (uint32_t i = 0; i < 10; i++) { t[288 + i] = k_ean_l[i]; t[304 + i] = k_ean_p[i]; }
        for (uint32_t i = 0; i < 16; i++) { t[320 + i] = k_fast_dx[i]; t[336 + i] = k_fast_dy[i]; }
        for (uint32_t i = 0; i < 160; i++) t[352 + i] = k_cv_rects[i];
        for (uint32_t i = 0; i < 128; i++) t[512 + i] = k_presets[i];
    }
    return (uint32_t)(uintptr_t)g_bm_vision_doc_state;
}
