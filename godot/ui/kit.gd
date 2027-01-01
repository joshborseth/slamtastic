class_name UiKit
extends RefCounted
## The look of everything flat on the screen, called Black Ice: black and white panels, and three colours with one meaning each.
## The chosen row turns white with black letters. Pictures stay in full colour. No yellow, no hazard stripes.

const INK := Color("f7f8f8")
const DIM := Color("b4b6b9")
const FAINT := Color("85888c")
const NIGHT := Color("050506")
const PANEL := Color(0.035, 0.035, 0.04, 0.84)
const PANEL_SOLID := Color("0d0d0f")
const EDGE := Color(1, 1, 1, 0.14)
## Chosen, on, won.
const MINT := Color("3ef2c8")
## My side and the other one, unless the settings say otherwise: ask `Settings` once it has them.
const OURS := Color("4f8dff")
const THEIRS := Color("ff4d6d")

## Fonts, once the menus have brought them in: headings, numbers, running text.
const FONT_HEAD := "res://ui/theme/fonts/slam-800.woff2"
const FONT_DIGITS := "res://ui/theme/fonts/digits-800.woff2"
const FONT_TEXT := "res://ui/theme/fonts/text-600.woff2"
const THEME := "res://ui/theme/slam_theme.tres"
