"""Build the UI and display font without variation data that the site never uses."""
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

FOLDER = Path(__file__).resolve().parents[2] / "public" / "fonts" / "roboto-flex"


def main():
    font = TTFont(FOLDER / "RobotoFlex.woff2", recalcTimestamp=False)
    # Keep every glyph and the complete ranges of the three axes used by the CSS.
    pins = {axis.axisTag: axis.defaultValue for axis in font["fvar"].axes
            if axis.axisTag not in {"wght", "wdth", "opsz"}}
    # IUP optimisation can round control-point deltas and change pixels at wider settings.
    instantiateVariableFont(font, pins, inplace=True, optimize=False)
    font.save(FOLDER / "RobotoFlex-Web.woff2")


if __name__ == "__main__":
    main()
