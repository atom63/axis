import type { ToolTexts } from './types'

/** English text for the tools. Every entry in `zh.ts` needs one here; `npm run verify:i18n` checks. */
export const enTools: ToolTexts = {
  "shared": {
    "inputs": {
      "layout.title": "Title",
      "layout.subtitle": "Subtitle",
      "layout.body": "Body",
      "layout.meta": "Meta",
      "caption": "Caption (empty = auto, - = off)"
    },
    "params": {
      "palette.preset": {
        "label": "Palette"
      },
      "glyph.face": {
        "label": "Face",
        "hint": "Auto follows the palette; or fix it to Sans, Song, Serif Italic or Geist.",
        "options": {
          "auto": "Auto",
          "noto": "Sans",
          "song": "Song",
          "italic": "Serif Italic",
          "atom63": "Geist"
        }
      },
      "post.grain": {
        "label": "Grain",
        "hint": "Adds a layer of print grain. 0 turns it off."
      },
      "post.gradientMap": {
        "label": "Gradient map",
        "hint": "Recolours the picture by its tones in the current palette: the darker of ink and background in the shadows, the lighter in the highlights, accent in between. 0 turns it off."
      },
      "layout.mode": {
        "label": "Type layout",
        "hint": "Avoid keeps the text clear of the picture's ink; overprint lets it sit on the picture, with an outline in the ground colour.",
        "options": {
          "off": "Off",
          "avoid": "Avoid",
          "overprint": "Overprint"
        }
      },
      "layout.solver": {
        "label": "Solver",
        "hint": "Picture over type: a title of up to three characters as wide as the type area, the picture standing in front of it on the bottom margin, every character at least 60% in sight. Cropped bleed: the lockup hangs top left, the picture bleeds off the right and bottom edges with its top on a line of the lockup, a section step from the type. Poster: type behind the object (short titles) or a cropped bleed (portrait and square pages); the picture may be enlarged, cropped or set in front of the title. Picture + lockup fills the type area with the picture and an interlocked lockup, a section step apart on the picture's outline. Type sets no picture: Interlocked splits the title and locks its pieces together, Stepped hangs each row of one size on a character of a row above; the page grids put the ink on the margins and column lines (justified, title column, six columns). Vertical stands the title in columns with the Latin turned a quarter down the far margin. Head and foot keeps the subtitle under the title and stands the smallest text on the bottom margin (Layout moves the foot). Grid aligns to column lines, split uses the space around the picture, free places boxes and snaps their edges.",
        "options": {
          "poster": "Poster",
          "picture": "Picture + lockup",
          "behind": "Picture over type",
          "crop": "Cropped bleed",
          "interlock": "Type · Interlocked",
          "stepped": "Type · Stepped",
          "justified": "Grid · Justified",
          "column": "Grid · Column",
          "columns": "Grid · Columns",
          "vertical": "Vertical · Turned Latin",
          "foot": "Head and foot",
          "grid": "Grid",
          "split": "Split",
          "free": "Free"
        }
      },
      "layout.pick": {
        "label": "Layout",
        "hint": "Poster: which structure; the second half are mirrored. Type: which lockup. Solvers: which layout of the solved set, 1 scoring best."
      },
      "layout.art": {
        "label": "Art",
        "hint": "Centred: the picture stays put and only the type is set. Solved: the picture's place and size are solved with the type, on the same grid.",
        "options": {
          "centre": "Centred",
          "solve": "Solved"
        }
      },
      "layout.ladder": {
        "label": "Type ladder",
        "hint": "The size levels of Grid · Columns, by ink height: the title is 1 and each level below is a share of it. A ladder the text does not fit gives way to a steeper one.",
        "options": {
          "fifth": "Gentle 1 : .67 : .44",
          "golden": "Golden 1 : .38 : .15",
          "two": "Two sizes 1 : .12",
          "dense": "Dense 1 : .26 : .1 : .065"
        }
      },
      "layout.pairing": {
        "label": "Face pairing",
        "hint": "The faces of the vertical poster: the title in Song or Hei, the Latin in serif italic, grotesk capitals or mono capitals.",
        "options": {
          "songItalic": "Song + serif italic",
          "heiGrotesk": "Hei + grotesk caps",
          "heiMono": "Hei + mono caps",
          "songGrotesk": "Song + grotesk caps"
        }
      },
      "layout.face": {
        "label": "Lockup faces",
        "hint": "The faces of the interlocked lockup and of picture + lockup: the title's face and weight, and the Latin beside it. A condensed Song is the Song at 72% of its width. A Traditional character the Simplified face lacks comes from the Traditional one.",
        "options": {
          "auto": "Auto (Song / Hei + serif italic)",
          "songLightItalic": "Light Song + serif italic",
          "songLightGrotesk": "Light Song + light grotesk caps",
          "narrowSong": "Condensed Song + Poppins",
          "narrowSongLight": "Light condensed Song + Poppins Light",
          "heiLightGrotesk": "Light Hei + light grotesk caps",
          "heiPoppins": "Black Hei + Poppins caps",
          "heiMontserrat": "Bold Hei + Montserrat caps",
          "heiOutfit": "Black Hei + Outfit",
          "heiRedHat": "Black Hei + Red Hat Display caps"
        }
      },
      "layout.titleFrame": {
        "label": "Title frame",
        "hint": "Type · Interlocked: the title stands in a frame of its own at the type area's width. The margin is one fixed number, and the frame's top snaps to three places: the margin line, the paper's edge, or one margin off the paper (bleed). Every other line keeps to the margins and the small text stands on the bottom margin; a title of two or three characters is set a character to a row.",
        "options": {
          "off": "Off",
          "margin": "On the margin",
          "edge": "On the paper edge",
          "bleed": "Bleed by one margin"
        }
      },
      "layout.turn": {
        "label": "Turned line",
        "hint": "Type · Interlocked: the date and the small text in Latin or figures become one line, turned a quarter clockwise and hung in the top left or top right corner (outer edge on the side margin, top on the top margin); a flat line of the same size stands in the bottom corner diagonally across to balance it. The lockup does not move. Ignored while the title frame is on.",
        "options": {
          "off": "Off",
          "right": "Right margin",
          "left": "Left margin"
        }
      },
      "layout.turnText": {
        "label": "Turned text",
        "hint": "What the turned line reads: the Latin name in capitals (once more, beside the lockup's), with the date flat in the other bottom corner, or the date and the small text in Latin or figures.",
        "options": {
          "name": "Name",
          "date": "Date"
        }
      },
      "layout.corners": {
        "label": "Four corners",
        "hint": "Picture + lockup: a title of four characters, one in each corner with its outer ink edges on the margin lines; the picture on the axis between the two rows, 48 from the type. The subtitle stands between the top two characters, the small text and the date between the bottom two. Ignored unless the title is four Han characters.",
        "options": {
          "off": "Off",
          "on": "Corners"
        }
      },
      "layout.surround": {
        "label": "Surround",
        "hint": "Picture + lockup: the picture in the middle of the page with a text frame on each side, all against the margin lines. The title at the top left, the Latin name turned a quarter on the right and as long as the picture is tall, the rest of the small text set vertically on the left, the kind and the date as the foot at the bottom right. The picture keeps 48 from the type on every side. Needs a Latin name and two parts of small text. Half surround: the picture in the top right corner of the type area, the title at the bottom left with the Latin name above it, the small text and the short lines of the body at the top left, the kind and the date as the foot at the bottom right. On the edge: the picture is the main visual, on the bottom and right margins, the title with the Latin name under it at the top left, the kind and the date at the top right, the other small text and the short lines of the body at the bottom left. Diagonal: the picture is the main visual at the top left, on the top and left margins; the title is at the bottom right with the Latin name above it; the kind and the date are at the top right, the other small text and the short lines of the body at the bottom left. Curve: four blocks down the page, left and right in turn: the title with the Latin name under it at the top left, the picture as the main visual on the right, the other small text and the short lines of the body on the left, the kind and the date at the bottom right.",
        "options": {
          "off": "Off",
          "on": "Surround",
          "half": "Half",
          "edge": "On the edge",
          "diagonal": "Diagonal",
          "curve": "Curve"
        }
      },
      "layout.marks": {
        "label": "Marks",
        "hint": "A mark in the interlocked lockup is drawn, not set from a font: as tall as the ink of the text beside it, as heavy as that text's strokes, one tight step away.",
        "options": {
          "none": "None",
          "date": "Arrow ↘ before the date",
          "info": "Ring ○ before the small text",
          "small": "Arrow ↘ and ring ○",
          "disc": "Disc ● after the title",
          "ring": "Ring ○ after the title",
          "arrow": "Arrow ↗ after the title"
        }
      },
      "layout.artScale": {
        "label": "Art size",
        "hint": "Centred: the picture's scale. Solved: the share of the type area it aims for (the square of the size)."
      },
      "layout.columns": {
        "label": "Columns"
      },
      "layout.rows": {
        "label": "Rows"
      },
      "layout.margin": {
        "label": "Margin"
      },
      "layout.textSize": {
        "label": "Text size"
      },
      "layout.showGrid": {
        "label": "Show grid"
      }
    },
    "palettes": {
      "paper-moss": "Paper Moss",
      "night-brass": "Night Brass",
      "hud-phosphor": "HUD Phosphor",
      "clay-ink": "Clay Ink",
      "tide-signal": "Tide Signal",
      "atom63-light": "Atom63 Light (Geist)",
      "atom63-dark": "Atom63 Dark (Geist)",
      "atom63-brand": "Atom63 Brand (Geist)",
      "atom63-chart": "Atom63 Chart (Geist)",
      "studio-white": "Studio White",
      "signal-blue": "Signal Blue",
      "ref-black-white": "Black & White",
      "ref-forest-lemon": "Forest & Lemon",
      "ref-lemon-black": "Lemon & Black",
      "ref-pink-black": "Pink & Black",
      "ref-royal-white": "Royal Blue & White",
      "ref-green-black": "Green & Black",
      "ref-violet-white": "Violet & White",
      "ref-black-pink": "Black & Pink",
      "ref-black-yellow-orange": "Black, Yellow & Orange",
      "ref-white-red": "White & Red",
      "ref-cream-blue": "Cream & Blue",
      "ref-white-violet-pink": "White, Violet & Pink",
      "ref-grey-black": "Grey & Black",
      "ref-rose-cream": "Rose & Cream",
      "ref-magenta-black": "Magenta & Black",
      "ref-green-yellow": "Green & Yellow",
      "ref-orange-black": "Orange & Black",
      "ref-grey-red": "Grey & Red",
      "ref-grey-blue": "Grey & Blue",
      "ref-grey-wine-magenta": "Grey, Wine & Magenta",
      "tri-mist": "Mist, Pear & Vermilion",
      "tri-pool": "Orange, Pool & Charcoal",
      "tri-gum": "Lemon, Candy & Ultramarine",
      "tri-marker": "Peach, Sage & Marker",
      "tri-postcard": "Ocean, Sunset & Coral",
      "tri-thaw": "Glacier, Meadow & Ink",
      "tri-graphite": "Graphite, Sakura & Lime",
      "grad-persimmon": "Persimmon",
      "grad-evening": "Evening",
      "grad-hawthorn": "Hawthorn",
      "grad-moss": "Moss Fire",
      "grad-chalk": "Chalk",
      "grad-sweetpea": "Sweet Pea",
      "grad-copper": "Copper",
      "grad-wisteria": "Wisteria",
      "grad-pencil": "Red & Blue Pencil",
      "grad-aquarium": "Aquarium"
    },
    "samples": {
      "sample:table-lamp": "Table lamp",
      "sample:chair": "Chair",
      "sample:pendant": "Pendant",
      "sample:side-table": "Side table",
      "sample:lantern": "Lantern",
      "sample:camera": "Camera",
      "sample:headphones": "Headphones",
      "sample:sneaker": "Sneaker",
      "sample:tote-bag": "Tote bag",
      "sample:soda-can": "Soda can",
      "sample:moka-pot": "Moka pot",
      "sample:monstera": "Monstera",
      "sample:helmet": "Helmet",
      "sample:tin-robot": "Tin robot",
      "sample:boombox": "Boombox",
      "sample:power-drill": "Power drill",
      "sample:pineapple": "Pineapple",
      "sample:chips-bag": "Chips bag",
      "sample:donut": "Donut",
      "sample:onigiri": "Onigiri",
      "sample:croissant": "Croissant",
      "sample:broccoli": "Broccoli",
      "sample:red-pepper": "Red pepper",
      "sample:banana": "Banana",
      "sample:watermelon-slice": "Watermelon slice",
      "sample:dancer": "Dancer",
      "sample:swimmer": "Swimmer",
      "sample:stair": "Stair",
      "sample:ridges": "Ridges",
      "sample:pebbles": "Pebbles",
      "sample:cloth": "Red cloth",
      "sample:night-boat": "Night boat",
      "sample:snow-umbrella": "Umbrella in snow",
      "sample:horse": "Black horse",
      "sample:long-coat": "Long coat",
      "sample:phone-off": "Phone off the hook",
      "sample:tulip": "Fading tulip",
      "sample:runner": "Runner",
      "sample:wave": "Wave"
    },
    "stats": {
      "frames": "Pictures",
      "ribs": "Ribs",
      "tiles": "Tiles",
      "changed": "Changed",
      "glyphs": "Glyphs",
      "versions": "Versions",
      "rings": "Rings",
      "plates": "Plates",
      "ink": "Ink",
      "score": "Score",
      "solver": "Solver",
      "head": "Title shape",
      "grid": "Grid",
      "fill": "Fill",
      "svg": "SVG",
      "subject": "Subject",
      "source": "Source",
      "tolerance": "Tolerance",
      "stretched": "Stretched",
      "moved": "Moved",
      "max shift": "Max shift",
      "levels": "Levels",
      "lines": "Lines",
      "labels": "Labels",
      "signs": "Signs",
      "max stretch": "Max stretch",
      "colours": "Colours",
      "regions": "Regions",
      "rows": "Rows",
      "glyph tiles": "Glyph tiles",
      "cells": "Cells",
      "layout": "Layout",
      "modules": "Modules",
      "callouts": "Callouts",
      "zones": "Zones"
    },
    "statValues": {
      "alpha": "Alpha",
      "backdrop": "Backdrop",
      "full frame": "Full frame"
    }
  },
  "tools": {
    "glyph-fill": {
      "name": "Glyph Fill",
      "description": "Use one character’s outline as a container and fill it with another.",
      "inputs": {
        "container": "Container",
        "fill": "Fill"
      },
      "params": {
        "glyph.detail": {
          "label": "Detail",
          "hint": "Grid subdivision. Higher means smaller, more fill characters and a truer outline."
        },
        "glyph.fillScale": {
          "label": "Scale",
          "hint": "Size of each fill character relative to its cell. Above 1 they overlap."
        },
        "glyph.mode": {
          "label": "Mode",
          "hint": "How character size varies: all the same, by coverage, or only along the edge.",
          "options": {
            "uniform": "Uniform",
            "coverage": "Coverage",
            "edge": "Edge"
          }
        },
        "glyph.threshold": {
          "label": "Threshold",
          "hint": "How much of a cell the container must cover before a character goes in. Higher = thinner, cleaner edges."
        },
        "palette.preset": {
          "hint": "The whole colour set. Atom63 presets also switch to the DS typeface."
        }
      },
      "presets": {
        "forest": "Forest 森 / 木",
        "light": "Light 光 / 日月星",
        "ampersand": "& / AND",
        "rain": "Rain 雨 / 水",
        "layout-forest": "Layout · Forest notes"
      }
    },
    "subject-mask": {
      "name": "Subject Mask",
      "description": "Upload a photo on a white or plain backdrop and cut out the subject. Every other image tool builds on this layer.",
      "inputs": {
        "subject": "Subject"
      },
      "params": {
        "palette.preset": {
          "hint": "Colours of the silhouette and the ground."
        },
        "mask.view": {
          "label": "View",
          "hint": "How to view the cut-out. Check shows a checkerboard that exposes rough edges. Whole photo keeps the background and its own colours.",
          "options": {
            "cutout": "Cutout",
            "silhouette": "Silhouette",
            "outline": "Outline",
            "check": "Check",
            "photo": "Whole photo"
          }
        }
      },
      "presets": {
        "check": "Check · Table lamp",
        "cutout": "Cutout · Chair",
        "silhouette": "Silhouette · Pendant",
        "outline": "Outline · Side table",
        "layout-pendant-overprint": "Layout · Pendant overprint",
        "layout-solve": "Layout · Solved photo",
        "map-chair": "Gradient map · Red chair"
      }
    },
    "image-stretch": {
      "name": "Image Stretch",
      "description": "Cut out the subject and pull it along its own pixels: cells of it, a ribbon that bends, the whole of it made long, or rays to every side.",
      "inputs": {
        "subject": "Subject"
      },
      "params": {
        "palette.preset": {
          "hint": "Ground and label colours."
        },
        "stretch.form": {
          "label": "Form",
          "hint": "How the subject is pulled. Ribbon and Long go by its shape: a wide one is pulled sideways, a tall one up and down.",
          "options": {
            "cells": "Cells",
            "ribbon": "Ribbon",
            "long": "Long",
            "burst": "Burst"
          }
        },
        "ribbon.length": {
          "label": "Length",
          "hint": "How far the ribbon is pulled out. 1 takes it off the page."
        },
        "ribbon.turns": {
          "label": "Bends",
          "hint": "How many times the ribbon turns back before it leaves the page."
        },
        "ribbon.size": {
          "label": "Width",
          "hint": "How wide the ribbon is. The subject grows with it."
        },
        "ribbon.slit": {
          "label": "Cut",
          "hint": "Where in the subject the pull begins, so how much of it is left."
        },
        "ribbon.gap": {
          "label": "Bend gap",
          "hint": "The space between two runs of the ribbon."
        },
        "ribbon.keep": {
          "label": "Keep",
          "hint": "A wide subject has a left and a right end, a tall one a foot and a top.",
          "options": {
            "base": "Left or foot",
            "tip": "Right or top"
          }
        },
        "long.pull": {
          "label": "Pull",
          "hint": "0 is the subject as it was, 1 pulls it from edge to edge."
        },
        "long.count": {
          "label": "Count",
          "hint": "How many stand side by side, each pulled in other places."
        },
        "long.cuts": {
          "label": "Places",
          "hint": "In how many places each one is pulled."
        },
        "long.uneven": {
          "label": "Uneven",
          "hint": "At 0 every place is pulled as long, at 1 some go very long and some stay short."
        },
        "long.gap": {
          "label": "Gap",
          "hint": "The space between them and around the page."
        },
        "burst.reach": {
          "label": "Reach",
          "hint": "How far the colours run out from the subject. 1 fills the page."
        },
        "burst.size": {
          "label": "Size",
          "hint": "How much of the page the subject takes."
        },
        "burst.twist": {
          "label": "Twist",
          "hint": "How far the rays turn on their way out. 0 is straight, the two sides turn opposite ways."
        },
        "burst.depth": {
          "label": "Depth",
          "hint": "How far inside the edge the colours are taken: close to it the outline, deeper the pattern on the subject."
        },
        "burst.rays": {
          "label": "Rays",
          "hint": "Few make broad bands, many make fine rays."
        },
        "stretch.depth": {
          "label": "Cuts",
          "hint": "How many times the picture is cut recursively. More = fine, dense strips; fewer = a few big blocks."
        },
        "stretch.share": {
          "label": "Share",
          "hint": "Share of cells that get stretched. 0 leaves the original, 1 stretches them all."
        },
        "stretch.reach": {
          "label": "Reach",
          "hint": "How far each cell stretches from its seam, as a share of the cell."
        },
        "stretch.direction": {
          "label": "Direction",
          "hint": "Stretch direction: 0 all vertical, 1 all horizontal, in between a mix."
        },
        "stretch.overlay": {
          "label": "Marks",
          "hint": "Adds corner ticks or index-and-ratio labels to stretched cells, like a technical diagram.",
          "options": {
            "none": "None",
            "marks": "Corner ticks",
            "label": "Ticks + ratio"
          }
        }
      },
      "presets": {
        "chair": "Chair · Horizontal",
        "table-lamp": "Table lamp · Vertical",
        "pendant": "Pendant · Mixed",
        "lantern": "Lantern · Night",
        "ribbon-sneaker": "Ribbon · Sneaker",
        "long-moka": "Long · Moka pot",
        "burst-donut": "Burst · Donut",
        "ribbon-lamp": "Ribbon · Table lamp",
        "long-sneaker": "Long · Sneaker",
        "burst-melon": "Burst · Watermelon",
        "layout-chair": "Layout · Chair, vertical title (grid)",
        "map-lamp": "Gradient map · Table lamp"
      }
    },
    "photo-glyph": {
      "name": "Photo Glyph",
      "description": "Cut the subject out of a photo and draw it in type: small characters filling its silhouette or the ground, a few big ones stretched to its shape, bands of words wound round it, or a mosaic of characters in every size.",
      "inputs": {
        "fill": "Fill",
        "subject": "Subject"
      },
      "params": {
        "photo.form": {
          "label": "Form",
          "hint": "How the type becomes the photo: small characters fill the silhouette, a few big ones stretch to it, bands wind round it, or squares of every size.",
          "options": {
            "grid": "Fill",
            "shape": "Stretch",
            "wrap": "Wrap",
            "mosaic": "Mosaic"
          }
        },
        "photo.detail": {
          "label": "Detail",
          "hint": "Grid subdivision. Higher means smaller, more characters and a clearer silhouette."
        },
        "photo.fillScale": {
          "label": "Scale",
          "hint": "Size of each character relative to its cell. Above 1 they overlap."
        },
        "photo.mode": {
          "label": "Mode",
          "hint": "How character size varies. Tone sizes them by the photo’s brightness, so volume shows.",
          "options": {
            "uniform": "Uniform",
            "coverage": "Coverage",
            "edge": "Edge",
            "tone": "Tone"
          }
        },
        "photo.region": {
          "label": "Region",
          "hint": "Fill the subject itself, or the negative space around it.",
          "options": {
            "subject": "Subject",
            "ground": "Ground"
          }
        },
        "photo.colour": {
          "label": "Colour",
          "hint": "Colour characters from the palette, or from the photo at that spot.",
          "options": {
            "palette": "Palette",
            "photo": "Photo"
          }
        },
        "shape.rows": {
          "label": "Rows",
          "hint": "How many rows of type the subject is divided into. Parts too thin or broken for type stay the photo."
        },
        "shape.uneven": {
          "label": "Uneven",
          "hint": "0 makes every row the same height, 1 makes some tall and some flat."
        },
        "shape.wave": {
          "label": "Wave",
          "hint": "The heights flow from top to bottom. One full round joins up with the start."
        },
        "shape.gap": {
          "label": "Gap",
          "hint": "How much is left between rows and between characters."
        },
        "shape.colour": {
          "label": "Inside",
          "hint": "The type shows the photo, or takes the palette.",
          "options": {
            "photo": "Photo",
            "palette": "Palette"
          }
        },
        "wrap.turn": {
          "label": "Turn",
          "hint": "Turns the bands round the subject. One full round joins up with the start."
        },
        "wrap.bands": {
          "label": "Bands",
          "hint": "How many bands from top to bottom."
        },
        "wrap.height": {
          "label": "Height",
          "hint": "How much of its space a band takes."
        },
        "wrap.lean": {
          "label": "Lean",
          "hint": "How far the bands lean to one side."
        },
        "wrap.solid": {
          "label": "Band",
          "hint": "Type printed on a band of colour, or type alone.",
          "options": {
            "band": "Band",
            "type": "Type only"
          }
        },
        "mosaic.detail": {
          "label": "Detail",
          "hint": "How much the photo must change before a character splits into smaller ones. More looks more like the photo, less keeps bigger characters."
        },
        "mosaic.least": {
          "label": "Splits",
          "hint": "How many times a big character may split into four."
        },
        "mosaic.size": {
          "label": "Size",
          "hint": "How much of the page the subject takes. Past 1 it runs off the page."
        },
        "mosaic.contrast": {
          "label": "Contrast",
          "hint": "How far a character’s colour is from its square."
        },
        "palette.preset": {
          "hint": "The whole colour set. Atom63 presets also switch to the DS typeface."
        }
      },
      "presets": {
        "lamp-tone": "Table lamp · Photo tone",
        "chair-sentence": "Chair · A sentence",
        "pendant-ground": "Pendant · Negative space",
        "lantern-tone": "Lantern · Photo colour",
        "layout-lamp-wrap": "Layout · Table lamp",
        "shape-pepper": "Stretch · Hot",
        "wrap-soda": "Wrap · Soda",
        "mosaic-banana": "Mosaic · Banana",
        "shape-soda": "Stretch · Soda",
        "wrap-dancer": "Wrap · Dancer",
        "mosaic-robot": "Mosaic · Robot"
      }
    },
    "photo-slice": {
      "name": "Slice Shift",
      "description": "Cut up the subject of a photo: strips, rings or squares that slide, thick slabs pulled apart, torn sheets of colour, or wheels turned against each other.",
      "inputs": {
        "subject": "Subject"
      },
      "params": {
        "slice.form": {
          "label": "Form",
          "hint": "How the subject is cut: slices that slide, slabs pulled apart, torn paper, or turned wheels.",
          "options": {
            "strips": "Strips",
            "slabs": "Slabs",
            "torn": "Torn",
            "discs": "Wheels"
          }
        },
        "slice.cut": {
          "label": "Cut",
          "hint": "Cut into horizontal strips, vertical strips, rings around the subject, or a grid of squares that swap places in pairs.",
          "options": {
            "rows": "Rows",
            "cols": "Columns",
            "rings": "Rings",
            "grid": "Grid"
          }
        },
        "slice.count": {
          "label": "Slices",
          "hint": "Number of slices (for the grid, squares per row). The only setting that reshuffles the cut."
        },
        "slice.shift": {
          "label": "Shift",
          "hint": "How far each slice moves; for the grid, how many pairs swap and how far apart. 0 is the original, 1 the largest shift."
        },
        "slice.protect": {
          "label": "Protect",
          "hint": "Share of the subject’s centre that stays still, so it stays recognisable."
        },
        "slice.ground": {
          "label": "Ground",
          "hint": "What sits behind the slices: a plain cut-out, a colour echo, or the whole photo.",
          "options": {
            "cutout": "Cut-out",
            "echo": "Echo",
            "photo": "Full photo"
          }
        },
        "slabs.open": {
          "label": "Open",
          "hint": "0 is the whole subject, 1 is pulled apart slab by slab."
        },
        "slabs.count": {
          "label": "Slabs",
          "hint": "How many slabs the subject is cut into."
        },
        "slabs.tilt": {
          "label": "Tilt",
          "hint": "How high you look from. Higher shows more of the cut faces."
        },
        "slabs.slide": {
          "label": "Slide",
          "hint": "How far each slab slides to the side."
        },
        "slabs.core": {
          "label": "Inside",
          "hint": "The cut faces show rings, one flat colour, or the subject’s own colours.",
          "options": {
            "rings": "Rings",
            "flat": "Flat",
            "photo": "Own colours"
          }
        },
        "torn.shift": {
          "label": "Shift",
          "hint": "How far each strip slides to the side. 0 is one straight picture."
        },
        "torn.count": {
          "label": "Strips",
          "hint": "How many strips the picture is torn into."
        },
        "torn.size": {
          "label": "Size",
          "hint": "How much of the page the subject takes. Past 1 it runs off the page."
        },
        "torn.zoom": {
          "label": "Zoom",
          "hint": "How differently the subject is enlarged from strip to strip."
        },
        "torn.slope": {
          "label": "Slope",
          "hint": "How far the tears slant."
        },
        "torn.edge": {
          "label": "Edge",
          "hint": "How wide the white core of the paper shows at a tear."
        },
        "discs.turn": {
          "label": "Turn",
          "hint": "How far each wheel is turned. 0 is the whole picture."
        },
        "discs.count": {
          "label": "Wheels",
          "hint": "How many wheels it is cut into."
        },
        "discs.size": {
          "label": "Size",
          "hint": "How much of the page the subject takes. Past 1 it runs off the page."
        },
        "discs.colours": {
          "label": "Colours",
          "hint": "How many ground colours the wheels take turns with. 1 keeps them all the same."
        },
        "discs.lift": {
          "label": "Shadow",
          "hint": "How high each wheel floats."
        },
        "palette.preset": {
          "hint": "Ground and label colours."
        }
      },
      "presets": {
        "lamp-rows": "Table lamp · Rows",
        "chair-echo": "Chair · Colour echo",
        "pendant-rings": "Pendant · Rings",
        "lantern-photo": "Lantern · Full photo",
        "lamp-grid": "Table lamp · Grid swap",
        "lantern-grid": "Lantern · Photo grid",
        "slabs-pepper": "Slabs · Red pepper",
        "torn-boombox": "Torn · Boombox",
        "discs-pineapple": "Wheels · Pineapple",
        "slabs-robot": "Slabs · Robot",
        "torn-dancer": "Torn · Dancer",
        "discs-tulip": "Wheels · Tulip"
      }
    },
    "contour": {
      "name": "Contour",
      "description": "Pile the subject of a photo (or a few characters) into a mountain: contour lines with elevations, bands of colour that spread out, a model cut from board, or rows of ridges.",
      "inputs": {
        "subject": "Subject",
        "peaks": "Peaks"
      },
      "params": {
        "contour.form": {
          "label": "Form",
          "hint": "What the lines round the subject become: a map, bands of colour, a stacked board model, or rows of ridges.",
          "options": {
            "map": "Map",
            "echo": "Echo",
            "stack": "Board model",
            "ridges": "Ridges"
          }
        },
        "contour.source": {
          "label": "Source",
          "hint": "Where the mountain comes from: the photo’s subject raised up, the peak characters, or the subject with characters carved in. Ripple spreads evenly spaced rings out from the subject’s edge, like water.",
          "options": {
            "subject": "Subject",
            "glyph": "Glyphs",
            "carve": "Carve",
            "ripple": "Ripple"
          }
        },
        "contour.levels": {
          "label": "Levels",
          "hint": "Number of contour lines. Fewer = broad masses, more = dense terrain lines."
        },
        "contour.relief": {
          "label": "Relief",
          "hint": "Strength of the terrain noise. 0 is a smooth hill; higher brings folds and small peaks."
        },
        "contour.spread": {
          "label": "Spread",
          "hint": "How far the foothills spread. Small hugs the outline, large spills into open plains."
        },
        "contour.style": {
          "label": "Style",
          "hint": "How the terrain is drawn: line work, colour bands, or stacked paper layers.",
          "options": {
            "lines": "Lines",
            "bands": "Bands",
            "paper": "Paper layers"
          }
        },
        "echo.flow": {
          "label": "Flow",
          "hint": "Pushes the bands out from the subject. One full round joins up with the start."
        },
        "echo.size": {
          "label": "Size",
          "hint": "How much of the page the subject takes."
        },
        "echo.width": {
          "label": "Width",
          "hint": "How wide the first band round the subject is."
        },
        "echo.grow": {
          "label": "Grow",
          "hint": "How much wider the bands get on their way out. 0 keeps them equal."
        },
        "echo.drift": {
          "label": "Drift",
          "hint": "Moves the outer bands down or up, like looking into a tunnel."
        },
        "echo.colours": {
          "label": "Bands",
          "hint": "Take the colours from the subject in the photo, the palette, or both.",
          "options": {
            "photo": "Photo",
            "palette": "Palette",
            "both": "Both"
          }
        },
        "stack.rise": {
          "label": "Height",
          "hint": "How thick each layer is. 0 is one flat sheet."
        },
        "stack.layers": {
          "label": "Layers",
          "hint": "How many layers from the ground to the summit."
        },
        "stack.tilt": {
          "label": "Tilt",
          "hint": "How far the model lies back. More looks more from the side."
        },
        "stack.spread": {
          "label": "Spread",
          "hint": "How far the slopes run out round the subject."
        },
        "stack.relief": {
          "label": "Relief",
          "hint": "How uneven the slopes are."
        },
        "ridges.rise": {
          "label": "Height",
          "hint": "How high the subject rises. 0 is a row of flat lines."
        },
        "ridges.count": {
          "label": "Ridges",
          "hint": "How many rows from top to bottom."
        },
        "ridges.weight": {
          "label": "Weight",
          "hint": "How much of a row its line takes."
        },
        "ridges.size": {
          "label": "Size",
          "hint": "How much of the page the subject takes."
        },
        "ridges.relief": {
          "label": "Relief",
          "hint": "How much the photo’s light and the uneven ground add to the ridges."
        },
        "palette.preset": {
          "hint": "The whole colour set: ground, line and accent."
        }
      },
      "presets": {
        "lamp-carve": "Table lamp · Carved",
        "pendant-bands": "Pendant · Bands",
        "side-table-paper": "Side table · Paper layers",
        "glyph-range": "Peaks · Night",
        "pendant-ripple": "Pendant · Ripple",
        "lantern-ripple-paper": "Lantern · Ripple paper",
        "layout-contour-song": "Layout · Contour in Song",
        "echo-monstera": "Echo · Monstera",
        "stack-lamp": "Board · Table lamp",
        "ridges-pepper": "Ridges · Red pepper",
        "echo-camera": "Echo · Camera",
        "stack-pepper": "Board · Red pepper",
        "ridges-robot": "Ridges · Robot"
      }
    },
    "sign-wall": {
      "name": "Sign Wall",
      "description": "Make shop signs from what is in the picture, each name stretched to fill its sign: a wall of them, a street, neon at night, or a crowd round one giant sign.",
      "inputs": {
        "subject": "Subject",
        "words": "Shop words, subject first"
      },
      "params": {
        "palette.preset": {
          "hint": "Overall ground and text colours."
        },
        "sign.form": {
          "label": "Form",
          "hint": "How the signs hang.",
          "options": {
            "wall": "Wall",
            "street": "Street",
            "neon": "Neon",
            "giant": "Giant"
          }
        },
        "sign.layout": {
          "label": "Layout",
          "hint": "How the subject meets the sign wall: split above and below, standing in front, or tiled from signs into its silhouette.",
          "options": {
            "split": "Split",
            "front": "In front",
            "fill": "Silhouette"
          }
        },
        "sign.type": {
          "label": "Type",
          "hint": "Sign typeface. Mixing Sans and Song looks most like a real street.",
          "options": {
            "mix": "Mixed",
            "sans": "Sans",
            "song": "Song"
          }
        },
        "sign.count": {
          "label": "Signs",
          "hint": "Number of signs. More = busier and more crowded."
        },
        "sign.skew": {
          "label": "Skew",
          "hint": "How much sign sizes differ. 0 is an even grid, 1 lets big signs crowd small ones."
        },
        "sign.sub": {
          "label": "Sub line",
          "hint": "The small line on each sign: opening hours, a street number or a masked phone number.",
          "options": {
            "none": "None",
            "hours": "Hours",
            "address": "Address",
            "phone": "Phone (masked)"
          }
        },
        "sign.colour": {
          "label": "Colours",
          "hint": "Where sign colours come from: picked from the photo, street paint colours, or the palette.",
          "options": {
            "photo": "From photo",
            "street": "Street paint",
            "palette": "Palette"
          }
        },
        "street.walk": {
          "label": "Walk",
          "hint": "Walk down the street. At 1 it is back where it began, so a loop never jumps."
        },
        "street.depth": {
          "label": "Depth",
          "hint": "How far off the end is. Low is a corridor, high a long street."
        },
        "street.count": {
          "label": "Signs",
          "hint": "Signs on each side of one stretch of the street."
        },
        "street.size": {
          "label": "Size",
          "hint": "How large the subject stands in the street."
        },
        "street.colour": {
          "label": "Colours",
          "hint": "Where the sign grounds come from. The far end takes the palette ground.",
          "options": {
            "photo": "From photo",
            "street": "Street paint",
            "palette": "Palette"
          }
        },
        "neon.blink": {
          "label": "Blink",
          "hint": "Lamps go off and on again in turn. At 1 it is back where it began, so a loop never jumps."
        },
        "neon.off": {
          "label": "Off",
          "hint": "Share of the signs that are off."
        },
        "neon.glow": {
          "label": "Glow",
          "hint": "How far the light spreads."
        },
        "neon.count": {
          "label": "Signs",
          "hint": "Signs on the wall."
        },
        "neon.size": {
          "label": "Size",
          "hint": "How large the subject is in front of the wall."
        },
        "neon.lights": {
          "label": "Lights",
          "hint": "Colours of the tubes.",
          "options": {
            "mix": "Mixed",
            "warm": "Warm",
            "cool": "Cool",
            "accent": "Palette"
          }
        },
        "giant.share": {
          "label": "Share",
          "hint": "Share of the picture the largest sign takes."
        },
        "giant.count": {
          "label": "Signs",
          "hint": "Small signs crowded beside it."
        },
        "giant.size": {
          "label": "Size",
          "hint": "How large the subject is on the giant sign."
        },
        "giant.colour": {
          "label": "Colours",
          "hint": "Where the sign grounds come from. The giant sign takes one the subject stands out from.",
          "options": {
            "photo": "From photo",
            "street": "Street paint",
            "palette": "Palette"
          }
        }
      },
      "presets": {
        "lamp-split": "Table lamp · Split",
        "chair-front": "Chair · In front",
        "lantern-fill": "Lantern · Silhouette",
        "pendant-street": "Pendant · Street paint",
        "street-lamp": "Street · Table lamp",
        "street-robot": "Street · Robot",
        "neon-sneaker": "Neon · Sneaker",
        "neon-boombox": "Neon · Boombox",
        "giant-pepper": "Giant sign · Red pepper",
        "giant-camera": "Giant sign · Camera",
        "layout-sign-street": "Layout · Street sign collage"
      }
    },
    "region-pattern": {
      "name": "Region Pattern",
      "description": "Split the photo into regions by colour and fill each with a black-and-white pattern matched to its tone, the darkest left solid. Patterns can be geometric or made of characters.",
      "inputs": {
        "subject": "Image",
        "glyphs": "Glyph tiles"
      },
      "params": {
        "palette.preset": {
          "hint": "Ground, pattern colour and one accent."
        },
        "region.count": {
          "label": "Regions",
          "hint": "How many colour regions. Fewer = bold print-like blocks, more = a fine collage."
        },
        "region.simplify": {
          "label": "Simplify",
          "hint": "Edge simplification. 0 follows the pixels with jagged edges; higher gives smooth, large shapes."
        },
        "region.scale": {
          "label": "Scale",
          "hint": "Base pattern spacing in pixels. Each region scales it 1 to 3 times by seed."
        },
        "region.library": {
          "label": "Library",
          "hint": "Pattern library: geometric lines, dots and grids, all characters, or geometry with a glyph region or two.",
          "options": {
            "mixed": "Mixed",
            "geometric": "Geometric",
            "glyph": "Glyphs"
          }
        },
        "region.scope": {
          "label": "Scope",
          "hint": "Split the whole photo, or only the subject (from Subject Mask) with the background left plain.",
          "options": {
            "photo": "Whole photo",
            "subject": "Subject only"
          }
        },
        "region.flow": {
          "label": "Flow",
          "hint": "Patterns flow along their own direction. 0 to 1 moves exactly whole tiles, for seamless loops."
        }
      },
      "presets": {
        "lamp-mixed": "Table lamp · Mixed",
        "chair-subject": "Chair · Subject only",
        "lantern-glyphs": "Lantern · Glyphs",
        "side-table-pixel": "Side table · Pixel edges",
        "layout-region-wrap": "Layout · Region pattern"
      }
    },
    "micrographics": {
      "name": "Micrographics",
      "description": "Measure the subject and write it up in industrial-label and HUD micro type, barcodes and readouts: around it, on a full spec sheet, beside its parts, or on labels stuck all over it.",
      "inputs": {
        "subject": "Subject image"
      },
      "params": {
        "palette.preset": {
          "hint": "Ground, the ink of the micrographics, and one accent."
        },
        "micro.form": {
          "label": "Form",
          "hint": "Where the measurements are written.",
          "options": {
            "around": "Around the subject",
            "spec": "Spec sheet",
            "parts": "Taken apart",
            "labels": "Stuck-on labels"
          }
        },
        "micro.flavor": {
          "label": "Flavor",
          "hint": "Label: a printed product label on a light ground. HUD: readouts and crosshairs on a dark screen.",
          "options": {
            "label": "Industrial label",
            "hud": "HUD readout"
          }
        },
        "micro.layout": {
          "label": "Layout",
          "hint": "Where the micrographics go: clusters in the corners, a strip along the bottom, both, or gathered into widget cards on their own (density sets 1, 2 or 3, each card built differently).",
          "options": {
            "corners": "Corners",
            "strip": "Strip",
            "both": "Corners + strip",
            "widget": "Widget"
          }
        },
        "micro.density": {
          "label": "Density",
          "hint": "How many modules per cluster and how many corners get one; callouts rise with it from 1 to 4."
        },
        "micro.image": {
          "label": "Image",
          "hint": "How the subject is drawn: the photo, or a 1-bit dither, flat pixels or halftone dots, as if printed on a label or shown on a screen.",
          "options": {
            "photo": "Photo",
            "dither": "Dither",
            "pixel": "Pixel",
            "halftone": "Halftone"
          }
        },
        "micro.script": {
          "label": "Script",
          "hint": "Label text in English, Chinese, or mixed Chinese, English and Japanese.",
          "options": {
            "en": "English",
            "zh": "Chinese",
            "mix": "Mixed"
          }
        },
        "micro.boot": {
          "label": "Boot",
          "hint": "Boot animation progress: text types out, leaders grow, modules appear in turn. 1 = everything shown."
        },
        "spec.reading": {
          "label": "Reading",
          "hint": "What the largest figure measures.",
          "options": {
            "area": "Share of the picture",
            "light": "Brightness",
            "colour": "Share of the main colour"
          }
        },
        "spec.scan": {
          "label": "Scan",
          "hint": "A line runs down the sheet and measures it again row by row while the figure turns over. 1 is back at the start, so a loop closes."
        },
        "spec.rows": {
          "label": "Rows",
          "hint": "How many rows of the subject are measured."
        },
        "spec.size": {
          "label": "Subject size",
          "hint": "1 fills the middle of the sheet; larger runs over its rules and type."
        },
        "spec.tilt": {
          "label": "Subject tilt",
          "hint": "How far the subject is turned, in degrees."
        },
        "parts.apart": {
          "label": "Apart",
          "hint": "0 is the whole subject; 1 lifts it apart until it fills the page."
        },
        "parts.count": {
          "label": "Parts",
          "hint": "How many slabs the subject is cut into."
        },
        "parts.shift": {
          "label": "Shift",
          "hint": "How far each slab moves to the side."
        },
        "parts.size": {
          "label": "Subject size",
          "hint": "How large the subject is. The larger, the less room between the slabs."
        },
        "labels.count": {
          "label": "Labels",
          "hint": "How many labels are stuck to the subject."
        },
        "labels.lift": {
          "label": "Lift",
          "hint": "The labels come off one by one and go back on. All are on at both 0 and 1."
        },
        "labels.size": {
          "label": "Label size",
          "hint": "How large the labels are. Too large and they cover each other."
        },
        "labels.tilt": {
          "label": "Tilt",
          "hint": "0 sticks every label straight, 1 by hand."
        },
        "labels.colour": {
          "label": "Label colours",
          "hint": "Coloured label stock, or only the colours of the palette.",
          "options": {
            "stock": "Coloured stock",
            "palette": "Palette"
          }
        }
      },
      "presets": {
        "lamp-label": "Table lamp · Product label",
        "chair-strip": "Chair · Spec strip",
        "lantern-hud": "Lantern · HUD",
        "pendant-hud-zh": "Pendant · Chinese HUD",
        "lamp-widget": "Table lamp · Widget card",
        "donut-dither": "Donut · Dithered label",
        "camera-pixel-hud": "Camera · Pixel HUD",
        "lantern-widgets-hud": "Lantern · HUD widget wall",
        "spec-camera": "Spec sheet · Camera",
        "spec-boombox": "Spec sheet · Boombox",
        "parts-moka": "Parts · Moka pot",
        "parts-pineapple": "Parts · Pineapple",
        "labels-helmet": "Labels · Helmet",
        "labels-banana": "Labels · Banana"
      }
    },
    "tape": {
      "name": "Tape",
      "description": "A torn piece of tape, or a paper clip, to hold things on the page.",
      "inputs": {},
      "params": {
        "palette.preset": {
          "hint": "Only the ground follows; tape has its own colour."
        },
        "tape.kind": {
          "label": "Kind",
          "options": {
            "masking": "Masking",
            "kraft": "Kraft",
            "duct": "Duct",
            "clear": "Clear",
            "matte": "Matte",
            "black": "Black",
            "white": "White",
            "clip": "Paper clip"
          }
        },
        "tape.length": {
          "label": "Length",
          "hint": "In widths of the tape. On a page its frame decides."
        }
      },
      "presets": {
        "masking": "Masking",
        "kraft": "Kraft",
        "duct": "Duct",
        "clear": "Clear",
        "matte": "Matte",
        "black": "Black",
        "white": "White",
        "clip": "Paper clip"
      }
    },
    "sticker": {
      "name": "Sticker",
      "description": "A round one, a burst, a label, or a photo’s subject cut out with a white edge. A corner can come away.",
      "inputs": {
        "words": "Words",
        "note": "Small line",
        "subject": "Photo"
      },
      "params": {
        "palette.preset": {
          "hint": "The sticker’s colours and the ground."
        },
        "sticker.shape": {
          "label": "Shape",
          "hint": "A cut-out shows the photo’s subject, the others show words.",
          "options": {
            "circle": "Circle",
            "burst": "Burst",
            "label": "Label",
            "cutout": "Cut-out"
          }
        },
        "sticker.color": {
          "label": "Colour",
          "options": {
            "accent": "Accent",
            "ink": "Ink",
            "secondary": "Secondary",
            "white": "White",
            "holo": "Holographic"
          }
        },
        "sticker.peel": {
          "label": "Peel",
          "hint": "How far one corner has come away."
        },
        "sticker.corner": {
          "label": "Corner",
          "options": {
            "bottom-right": "Bottom right",
            "bottom-left": "Bottom left",
            "top-left": "Top left",
            "top-right": "Top right"
          }
        },
        "sticker.gloss": {
          "label": "Gloss"
        }
      },
      "presets": {
        "free": "Round · Free entry",
        "burst": "Burst · Not for sale",
        "fragile": "Label · Fragile",
        "holo": "Holographic · 9",
        "camera": "Cut-out · Camera"
      }
    },
    "data-chart": {
      "name": "Data Chart",
      "description": "A few typed rows as a table, a timeline, bars, lanes or a grid. Lengths are drawn to scale.",
      "inputs": {
        "rows": "Rows (two spaces: next column, * marks, # heads)"
      },
      "params": {
        "palette.preset": {
          "hint": "The colour of the type, the bars and the ground."
        },
        "chart.kind": {
          "label": "Structure",
          "hint": "The same rows, set another way. A timeline reads the times in the first column, bars the first number after the name.",
          "options": {
            "table": "Table",
            "timeline": "Timeline",
            "bars": "Bars",
            "lanes": "Lanes",
            "grid": "Grid"
          }
        },
        "chart.run": {
          "label": "Direction",
          "hint": "A table always has a row to a line; Parted sets its words at the two sides and leaves the middle to a picture; in one half, the lines run on through the other.",
          "options": {
            "across": "Across",
            "down": "Down",
            "parted": "Parted",
            "start": "Left half",
            "end": "Right half"
          }
        },
        "chart.fill": {
          "label": "Fill",
          "hint": "One ink draws it in the ink alone, Reversed in the colour of the paper: for a panel or a photo.",
          "options": {
            "open": "Lines",
            "solid": "Solid",
            "mono": "One ink",
            "reversed": "Reversed"
          }
        },
        "chart.line": {
          "label": "Line",
          "hint": "The lines between two rows or two cells."
        },
        "chart.face": {
          "label": "Typeface",
          "options": {
            "sans": "Sans",
            "narrow": "Narrow",
            "wide": "Wide",
            "mono": "Mono",
            "serif": "Serif"
          }
        },
        "chart.grow": {
          "label": "Drawn",
          "hint": "From 0 to 1 it is drawn row by row; key it on the timeline."
        }
      },
      "presets": {
        "table": "Table · Last ferry",
        "timeline": "Timeline · One evening",
        "bars": "Bars · Coffee",
        "lanes": "Lanes · Night swim",
        "grid": "Grid · Bread",
        "day": "Timeline down · One evening"
      }
    },
    "merged-outline": {
      "name": "Merged Outline",
      "description": "Letters and small shapes with even bands of colour round them. Where they stand close the bands run into one, so the outermost takes the form of the word.",
      "inputs": {
        "word": "Word (a space starts a row)"
      },
      "params": {
        "merge.bands": {
          "label": "Bands",
          "hint": "Bands of colour round the letters. After every second one there is a gap in the ground's colour."
        },
        "merge.width": {
          "label": "Band width"
        },
        "merge.loose": {
          "label": "Looseness",
          "hint": "At 0 the letters stand straight; higher, each turns and changes size more."
        },
        "merge.shapes": {
          "label": "Small shapes",
          "options": {
            "mixed": "Mixed",
            "none": "None",
            "dots": "Dots",
            "sparks": "Sparks",
            "flowers": "Flowers",
            "drops": "Drops"
          }
        },
        "merge.push": {
          "label": "Push",
          "hint": "The bands move outward from the letters. At a whole number the picture is the same as at 0, so it loops without a seam."
        },
        "merge.face": {
          "label": "Face",
          "options": {
            "heavy": "Heavy",
            "narrow": "Narrow",
            "wide": "Wide",
            "black": "Black",
            "hanWide": "Wide Chinese"
          }
        }
      },
      "presets": {
        "play": "一起玩 · Shapes",
        "hum": "HUM · Rings",
        "rain": "下雨天 · Drops",
        "fruit": "RIPE · Sticker"
      }
    },
    "every-version": {
      "name": "Every Version",
      "description": "The same words laid out up to a hundred times, all printed on one sheet, with the last version left open in the ink. The sheet can also open into the pile it was made from.",
      "inputs": {
        "title": "Title",
        "text": "Text",
        "facts": "Small type (a line is a block, / breaks it, # is the number of the version)"
      },
      "params": {
        "version.count": {
          "label": "Versions",
          "hint": "How many versions there are. The last one is on top, so go back to see an earlier one."
        },
        "version.open": {
          "label": "Open",
          "hint": "At 0 all of them are printed on one sheet, at 1 each is a sheet of its own in a pile."
        },
        "version.ink": {
          "label": "Ink",
          "hint": "How strong the versions under the last one are printed."
        },
        "version.cover": {
          "label": "Cover",
          "hint": "The flat ink that the last version is left open in. More of it makes the last version clearer and the others fainter."
        },
        "version.inks": {
          "label": "Inks",
          "options": {
            "one": "One",
            "two": "Two"
          }
        },
        "version.face": {
          "label": "Typeface",
          "options": {
            "sans": "Sans",
            "narrow": "Narrow",
            "wide": "Wide",
            "mono": "Mono",
            "serif": "Serif"
          }
        }
      },
      "presets": {
        "birds": "Birds Leave Early · One sheet",
        "pile": "Birds Leave Early · Pile",
        "tide": "退潮以后 · Two inks",
        "night": "Leave the Light On · Night"
      }
    },
    "type-void": {
      "name": "Type Void",
      "description": "A few large letters round an empty shape, each reaching from the shape to the edge of the page. Where the shape comes near an edge the letters there are short, and on the other side long. Three to six letters a half read best.",
      "inputs": {
        "word": "Words, half above and half below"
      },
      "params": {
        "void.shape": {
          "label": "Empty shape",
          "options": {
            "circle": "Circle",
            "square": "Square",
            "flower": "Flower",
            "star": "Star",
            "diamond": "Diamond"
          }
        },
        "void.size": {
          "label": "Size"
        },
        "void.away": {
          "label": "Off centre",
          "hint": "How far the empty shape is from the middle. 0 is the middle."
        },
        "void.orbit": {
          "label": "Orbit",
          "hint": "Which way the empty shape is off the centre; once round is 1, and the letters follow. At a whole number the picture is the same as at 0, so it loops without a seam. With no distance off centre nothing moves."
        },
        "void.look": {
          "label": "Look",
          "options": {
            "letters": "Letters only",
            "cells": "A colour for each"
          }
        },
        "void.face": {
          "label": "Face",
          "options": {
            "heavy": "Heavy",
            "narrow": "Narrow",
            "wide": "Wide",
            "black": "Black",
            "hanWide": "Wide Chinese"
          }
        }
      },
      "presets": {
        "open": "OPEN SPACE · Circle",
        "moon": "MOON · Letters only",
        "table": "ROUND TABLE · Flower",
        "door": "下雨了 别出门 · Square"
      }
    },
    "pattern-ground": {
      "name": "Pattern Ground",
      "description": "Five patterns that fill the page: stripes, braids, rings, geometric parts and strata. A word can hide in them: inside its letters the stripes turn, the colours change or the layers slip.",
      "inputs": {
        "word": "Word, if any (a space starts a row)"
      },
      "params": {
        "palette.preset": {
          "hint": "A pattern takes four colours. With a word in a braid, rings or parts, the ground keeps to two and the word has the others."
        },
        "pattern.kind": {
          "label": "Pattern",
          "options": {
            "stripes": "Stripes",
            "braid": "Braid",
            "rings": "Rings",
            "parts": "Parts",
            "strata": "Strata"
          }
        },
        "pattern.count": {
          "label": "Count",
          "hint": "Cells across the page; for braids and strata, how many down it."
        },
        "pattern.fine": {
          "label": "Fineness",
          "hint": "Lines or rings in each cell, or strands in a braid."
        },
        "pattern.weight": {
          "label": "Weight"
        },
        "pattern.change": {
          "label": "Variation",
          "hint": "At 0 every cell is alike; higher, they differ in direction, size or colour. Braids get tighter. In stripes with a word only the letters change."
        },
        "pattern.shift": {
          "label": "Shift",
          "hint": "At a whole number the picture is the same as at 0, so it loops without a seam."
        }
      },
      "presets": {
        "turn": "转 · Stripes",
        "patchwork": "Striped patchwork",
        "braid": "Braid",
        "targets": "OK · Rings",
        "parts": "Geometric parts",
        "strata": "山 · Strata"
      }
    },
    "type-rings": {
      "name": "Type Around",
      "description": "Words that go round a ball, up a cone or along the arms of a snowflake. Each comes back to where it began, so it loops without a seam.",
      "inputs": {
        "ring": "Words",
        "ball": "On the ball",
        "top": "On top (* is a star)"
      },
      "params": {
        "palette.preset": {
          "hint": "The type, what it goes round and the ground."
        },
        "rings.form": {
          "label": "Form",
          "hint": "On a cone a space starts the next tier, up to eight. A snowflake reads from the middle out, best with up to six letters an arm.",
          "options": {
            "rings": "Ball",
            "cone": "Cone",
            "flake": "Snowflake"
          }
        },
        "rings.push": {
          "label": "Push",
          "hint": "How many rings it has gone out. At a whole number the picture is the one at 0, so it loops without a seam."
        },
        "rings.letters": {
          "label": "Letters a ring",
          "hint": "A whole number of times the words. More letters make closer rings."
        },
        "rings.ball": {
          "label": "Ball",
          "hint": "At 0 there is no ball, and the letters grow from the middle."
        },
        "rings.bounce": {
          "label": "Bounce",
          "hint": "The ball jumps each time a ring goes out."
        },
        "rings.shade": {
          "label": "Dot shade"
        },
        "rings.face": {
          "label": "Face",
          "options": {
            "heavy": "Heavy",
            "narrow": "Narrow",
            "wide": "Wide",
            "black": "Black",
            "hanWide": "Wide Han"
          }
        },
        "cone.turn": {
          "label": "Turn",
          "hint": "How many half turns it has made. At a whole number the picture is the one at 0, so it loops without a seam."
        },
        "cone.taper": {
          "label": "Taper",
          "hint": "1 is a cone, 0 a straight tin."
        },
        "cone.tilt": {
          "label": "Tilt",
          "hint": "From how high up it is seen: more bends the lines more."
        },
        "cone.band": {
          "label": "Band height"
        },
        "cone.lines": {
          "label": "Lines",
          "hint": "How many a tier; 0 is none."
        },
        "cone.face": {
          "label": "Face",
          "options": {
            "heavy": "Heavy",
            "narrow": "Narrow",
            "wide": "Wide",
            "black": "Black",
            "hanWide": "Wide Han"
          }
        },
        "flake.turn": {
          "label": "Turn",
          "hint": "How many arms it has turned on. After every 3 the picture is the first one again, so 0 to 3 loops without a seam."
        },
        "flake.arms": {
          "label": "Arms"
        },
        "flake.lines": {
          "label": "Lines",
          "hint": "0 is none."
        },
        "flake.gap": {
          "label": "Line gap"
        },
        "flake.twigs": {
          "label": "Twigs",
          "hint": "How far the twigs reach; 0 is none."
        },
        "flake.face": {
          "label": "Face",
          "hint": "With one face there is no change on the way.",
          "options": {
            "mixed": "Mixed",
            "heavy": "Heavy",
            "narrow": "Narrow",
            "wide": "Wide",
            "black": "Black",
            "hanWide": "Wide Han"
          }
        }
      },
      "presets": {
        "ho": "HO HO HO",
        "echo": "回声 Echo",
        "tunnel": "OUT tunnel",
        "orbit": "Once more around",
        "tree": "ROCK AROUND THE TREE",
        "hill": "Up, tier by tier",
        "tin": "Tin",
        "cone": "Cornet",
        "snow": "SNOW",
        "han": "大雪 Heavy snow",
        "bloom": "BLOOM",
        "spin": "GO"
      }
    },
    "object": {
      "name": "Object",
      "description": "Clips, a pin, torn paper, a tag, a stamp and a receipt: photos already cut out, to lay on the page.",
      "inputs": {},
      "params": {
        "palette.preset": {
          "hint": "Only the ground follows; an object has its own colours."
        },
        "object.kind": {
          "label": "Kind",
          "options": {
            "paper-clip": "Paper clip",
            "binder-clip": "Binder clip",
            "push-pin": "Push pin",
            "torn-paper": "Torn paper",
            "torn-kraft": "Torn kraft",
            "hang-tag": "Hang tag",
            "stamp": "Blank stamp",
            "receipt": "Blank receipt"
          }
        },
        "object.shadow": {
          "label": "Shadow"
        }
      },
      "presets": {
        "paper-clip": "Paper clip",
        "binder-clip": "Binder clip",
        "push-pin": "Push pin",
        "torn-paper": "Torn paper",
        "torn-kraft": "Torn kraft",
        "hang-tag": "Hang tag",
        "stamp": "Blank stamp",
        "receipt": "Blank receipt"
      }
    },
    "ribbed-glass": {
      "name": "Ribbed Glass",
      "description": "A pane of patterned glass over the page. Its ribs break up the photo and the type under it.",
      "inputs": {},
      "params": {
        "palette.preset": {
          "hint": "Only the ground follows; the glass has no colour of its own."
        },
        "glass.kind": {
          "label": "Pattern",
          "options": {
            "reeds": "Reeds",
            "steps": "Steps",
            "waves": "Waves",
            "blocks": "Blocks"
          }
        },
        "glass.rib": {
          "label": "Rib width",
          "hint": "How wide one rib is, in page pixels."
        },
        "glass.bend": {
          "label": "Refraction",
          "hint": "Further right, the page under it is thrown further."
        },
        "glass.frost": {
          "label": "Frost",
          "hint": "How blurred it is behind the glass."
        },
        "glass.fade": {
          "label": "Fade in",
          "hint": "How long the way is from plain glass to full ribs, from the left (from the top for steps). 0 is a hard edge."
        },
        "glass.tall": {
          "label": "Proportion",
          "hint": "How many times as high as it is wide. On a page its frame decides."
        }
      },
      "presets": {
        "reeds": "Reeds",
        "fine": "Fine reeds",
        "fade": "Reeds fading in",
        "steps": "Steps",
        "waves": "Waves",
        "blocks": "Blocks"
      }
    },
    "gradient": {
      "name": "Gradient",
      "description": "A gradient that fills the page: pick its shape, then its colours. The grain gathers where the colours change.",
      "inputs": {},
      "params": {
        "palette.preset": {
          "hint": "Silk and folded light look like light on a dark ground and like ink on a light one."
        },
        "gradient.shape": {
          "label": "Shape",
          "options": {
            "arc": "Arc",
            "bands": "Bands",
            "silk": "Silk",
            "tube": "Tube",
            "fold": "Folded light",
            "metal": "Liquid metal"
          }
        },
        "gradient.size": {
          "label": "Size"
        },
        "gradient.bend": {
          "label": "Bend",
          "hint": "Higher curves and curls more; 0 is close to straight."
        },
        "gradient.turn": {
          "label": "Direction"
        },
        "gradient.grain": {
          "label": "Grain",
          "hint": "It gathers where the colours change and leaves flat areas nearly clean."
        },
        "gradient.flow": {
          "label": "Flow",
          "hint": "0 and 1 are the same picture, so going from 0 to 1 loops without a seam."
        }
      },
      "presets": {
        "arc": "Arc · Persimmon",
        "arc-evening": "Arc · Evening",
        "bands": "Bands · Hawthorn",
        "bands-moss": "Bands · Moss Fire",
        "silk": "Silk · Moss Fire",
        "silk-pencil": "Silk · Red & Blue Pencil",
        "tube": "Tube · Chalk",
        "tube-sweetpea": "Tube · Sweet Pea",
        "fold": "Folded light · Aquarium",
        "fold-pencil": "Folded light · Red & Blue Pencil",
        "metal": "Liquid metal · Copper",
        "metal-wisteria": "Liquid metal · Wisteria"
      }
    },
    "object-3d": {
      "name": "3D Object",
      "description": "Eight solids of liquid metal, each seed growing another one, and twelve simple things, from a padlock to cherries, in the material, colours and light you pick. Seen from any angle or turning all the way round.",
      "inputs": {},
      "params": {
        "solid.kind": {
          "label": "Shape",
          "options": {
            "ring": "Thorn ring",
            "knot": "Thorn knot",
            "burr": "Burr",
            "flare": "Flare",
            "corner": "Thorn corner",
            "crest": "Thorn crest",
            "frame": "Thorn frame",
            "vine": "Thorn vine",
            "cursor": "Cursor",
            "star": "Asterisk",
            "pen": "Pen curve",
            "spring": "Spring",
            "bubble": "Speech bubble",
            "link": "Chain link",
            "die": "Die",
            "cherry": "Cherries",
            "lock": "Padlock",
            "bell": "Bell",
            "bulb": "Light bulb",
            "pin": "Push pin"
          }
        },
        "solid.look": {
          "label": "Material",
          "hint": "The metal and the light on it. Accent takes its colour from the palette.",
          "options": {
            "chrome": "Chrome",
            "soft": "Studio chrome",
            "acid": "Striped chrome",
            "black": "Black chrome",
            "gold": "Gold",
            "oil": "Oil film",
            "colour": "Accent"
          }
        },
        "solid.finish": {
          "label": "Material",
          "hint": "As it comes is the look each thing has of its own.",
          "options": {
            "own": "As it comes",
            "gloss": "Gloss",
            "rubber": "Rubber + metal",
            "glaze": "Glaze",
            "resin": "Resin",
            "metal": "Mirror metal",
            "satin": "Satin metal",
            "cord": "Corduroy",
            "terrazzo": "Terrazzo",
            "stripe": "Candy stripe",
            "oil": "Oil film"
          }
        },
        "solid.colour": {
          "label": "Colours",
          "hint": "Palette takes them from the one picked below.",
          "options": {
            "own": "As it comes",
            "palette": "Palette",
            "signal": "Signal",
            "candy": "Candy",
            "field": "Field",
            "mono": "Mono"
          }
        },
        "solid.light": {
          "label": "Light",
          "options": {
            "own": "As it comes",
            "soft": "Softbox",
            "hard": "Hard sun",
            "window": "Window",
            "duo": "Warm and cool"
          }
        },
        "solid.turn": {
          "label": "Turn",
          "hint": "Once round its upright axis. 1 is the same picture as 0, so it loops without a seam."
        },
        "solid.tilt": {
          "label": "Tilt",
          "hint": "To the right, its top leans towards you."
        },
        "solid.lean": {
          "label": "Lean",
          "hint": "Leans to the left or the right in the picture."
        },
        "solid.dense": {
          "label": "Density",
          "hint": "To the right: more thorns."
        },
        "solid.weight": {
          "label": "Weight"
        },
        "solid.long": {
          "label": "Thorn length"
        }
      },
      "presets": {
        "ring": "Thorn ring",
        "knot": "Thorn knot",
        "burr": "Burr",
        "flare": "Flare",
        "corner": "Thorn corner",
        "crest": "Thorn crest",
        "frame": "Thorn frame",
        "vine": "Thorn vine",
        "cursor": "Cursor",
        "star": "Asterisk",
        "pen": "Pen curve",
        "spring": "Spring",
        "bubble": "Speech bubble",
        "link": "Chain link",
        "die": "Die",
        "cherry": "Cherries",
        "lock": "Padlock",
        "bell": "Bell",
        "bulb": "Light bulb",
        "pin": "Push pin"
      }
    },
    "paint-mark": {
      "name": "Paint Marks",
      "description": "Rings, lines, crosses and arrows from a spray can, and ink that was thrown. They lie straight on the page, and each seed is another go.",
      "inputs": {},
      "params": {
        "paint.kind": {
          "label": "Mark",
          "options": {
            "ring": "Sprayed ring",
            "line": "Sprayed line",
            "cross": "Sprayed cross",
            "arrow": "Sprayed arrow",
            "cloud": "Spray cloud",
            "blot": "Blot",
            "splash": "Splash",
            "streak": "Flicked ink"
          }
        },
        "paint.colour": {
          "label": "Colour",
          "options": {
            "accent": "Accent",
            "ink": "Ink",
            "secondary": "Secondary",
            "background": "Ground"
          }
        },
        "paint.weight": {
          "label": "Weight",
          "hint": "How thick the sprayed line is, or how large the blot."
        },
        "paint.loose": {
          "label": "Spatter"
        },
        "paint.drips": {
          "label": "Drips",
          "hint": "From 0 up the paint runs down the page; it can be keyed."
        }
      },
      "presets": {
        "ring": "Sprayed ring",
        "line": "Sprayed line",
        "cross": "Sprayed cross",
        "arrow": "Sprayed arrow",
        "cloud": "Spray cloud",
        "blot": "Blot",
        "splash": "Splash",
        "streak": "Flicked ink"
      }
    },
    "future-parts": {
      "name": "Future Parts",
      "description": "Thirty small parts for a page that looks forward from the past: thorns of liquid metal, rooms of lines, made-up instruments and frames. Each can be denser and each moves; most can also be heavier, or quite another one.",
      "inputs": {},
      "params": {
        "future.kind": {
          "label": "Part",
          "options": {
            "corner": "Thorn corner",
            "crest": "Thorn crest",
            "wreath": "Thorn ring",
            "flare": "Flare",
            "joints": "Liquid joints",
            "blaze": "Blaze wheel",
            "tunnel": "Tunnel",
            "horizon": "Horizon",
            "terrain": "Terrain",
            "ball": "Striped ball",
            "ripple": "Slipped rings",
            "globe": "Globe",
            "twist": "Twist",
            "chain": "Coil",
            "flow": "Flow",
            "orbit": "Orbits",
            "phases": "Moon phases",
            "scope": "Scope",
            "ruler": "Scale",
            "circuit": "Circuit",
            "finger": "Fingerprint",
            "matrix": "Lamps",
            "platter": "Disc",
            "burst": "Dot burst",
            "speed": "Speed bars",
            "plate": "Title frame",
            "pod": "Capsule window",
            "form": "Node form",
            "desktop": "Old window",
            "girder": "Girder"
          }
        },
        "future.look": {
          "label": "Surface",
          "options": {
            "metal": "Liquid metal",
            "flat": "Flat"
          }
        },
        "future.dense": {
          "label": "Density",
          "hint": "To the right: more lines, cells and thorns."
        },
        "future.line": {
          "label": "Weight",
          "hint": "How thick the lines are, in pixels of the picture, however large the part is. On metal it is the thorns, which grow with the part."
        },
        "future.run": {
          "label": "Motion",
          "hint": "One round of turning, flowing or blinking. 1 is the same picture as 0, so it loops without a seam."
        },
        "future.colour": {
          "label": "Colour",
          "options": {
            "ink": "Ink",
            "accent": "Accent",
            "secondary": "Second"
          }
        }
      },
      "presets": {
        "corner": "Thorn corner",
        "crest": "Thorn crest",
        "wreath": "Thorn ring",
        "flare": "Flare",
        "joints": "Liquid joints",
        "blaze": "Blaze wheel",
        "tunnel": "Tunnel",
        "horizon": "Horizon",
        "terrain": "Terrain",
        "ball": "Striped ball",
        "ripple": "Slipped rings",
        "globe": "Globe",
        "twist": "Twist",
        "chain": "Coil",
        "flow": "Flow",
        "orbit": "Orbits",
        "phases": "Moon phases",
        "scope": "Scope",
        "ruler": "Scale",
        "circuit": "Circuit",
        "finger": "Fingerprint",
        "matrix": "Lamps",
        "platter": "Disc",
        "burst": "Dot burst",
        "speed": "Speed bars",
        "plate": "Title frame",
        "pod": "Capsule window",
        "form": "Node form",
        "desktop": "Old window",
        "girder": "Girder"
      }
    },
    "barrier-grid": {
      "name": "Barrier Grid",
      "description": "A few pictures cut into strips and printed as one, under a clear card with stripes on it. The card slides by a strip and the picture changes: words that take turns, a figure that moves, or your own photo.",
      "inputs": {
        "words": "Words that take turns, a space between them",
        "subject": "Photo"
      },
      "params": {
        "grid.form": {
          "label": "Form",
          "options": {
            "words": "Words",
            "figure": "Figure",
            "photo": "Your photo"
          }
        },
        "grid.figure": {
          "label": "Figure",
          "options": {
            "birds": "Birds",
            "eye": "Eye",
            "walker": "Walker"
          }
        },
        "grid.motion": {
          "label": "Motion",
          "options": {
            "swing": "Swing",
            "turn": "Turn",
            "jump": "Jump",
            "near": "Near and far"
          }
        },
        "grid.slide": {
          "label": "Slide",
          "hint": "The card goes over the pictures and back; once there and back is 1. 1 is the same picture as 0, so it loops without a seam."
        },
        "grid.amount": {
          "label": "Amount",
          "hint": "How far apart the first and the last picture are. With too little nobody sees it move."
        },
        "grid.frames": {
          "label": "Pictures",
          "hint": "More of them move more smoothly and print fainter. Two or three read best."
        },
        "grid.count": {
          "label": "Stripes",
          "hint": "How many slits there are across the picture. More are finer."
        },
        "grid.cover": {
          "label": "Card size",
          "hint": "At 1 the card covers the whole picture. A smaller one leaves the strips bare on the left."
        },
        "grid.face": {
          "label": "Face",
          "options": {
            "heavy": "Heavy",
            "narrow": "Narrow",
            "wide": "Wide",
            "black": "Black",
            "hanWide": "Wide Chinese"
          }
        }
      },
      "presets": {
        "open": "开 关 · Open, closed",
        "birds": "Birds",
        "robot": "Jump · Tin robot",
        "yes": "YES NO",
        "eye": "A blink",
        "soda": "Turn · Soda can",
        "countdown": "3 2 1",
        "walker": "Walker",
        "tote": "Swing · Tote bag",
        "pepper": "Near and far · Pepper"
      }
    },
    "texture": {
      "name": "Texture",
      "description": "One picture or gradient in ten textures: flat, cut paper, pen, wireframe, contour, dots, grain, dither, pixels, characters. Or cut into bands, a texture each.",
      "inputs": {
        "subject": "Photo",
        "chars": "Characters"
      },
      "params": {
        "palette.preset": {
          "hint": "With its own colours only the ground follows; a gradient takes its colours from here."
        },
        "texture.form": {
          "label": "Form",
          "options": {
            "one": "One",
            "columns": "Columns",
            "rows": "Rows"
          }
        },
        "texture.kind": {
          "label": "Texture",
          "options": {
            "flat": "Flat",
            "cut": "Cut paper",
            "line": "Pen",
            "wire": "Wireframe",
            "contour": "Contour",
            "dots": "Dots",
            "grain": "Grain",
            "dither": "Dither",
            "pixel": "Pixels",
            "type": "Characters"
          }
        },
        "texture.source": {
          "label": "Picture",
          "hint": "Automatic cuts the subject out and takes a scene whole. A gradient needs no photo.",
          "options": {
            "photo": "Automatic",
            "subject": "Subject",
            "whole": "Whole photo",
            "arc": "Gradient · Arc",
            "bands": "Gradient · Bands",
            "silk": "Gradient · Silk",
            "tube": "Gradient · Tube",
            "fold": "Gradient · Folded light",
            "metal": "Gradient · Metal"
          }
        },
        "texture.count": {
          "label": "Bands"
        },
        "texture.slide": {
          "label": "Slide",
          "hint": "The textures slide over the picture, which stands still. 1 is the same as 0, so it loops without a seam."
        },
        "texture.weight": {
          "label": "Weight",
          "hint": "0 is the lightest, 1 the fullest."
        },
        "texture.size": {
          "label": "Size",
          "hint": "How large dots, cells and characters are, and how far apart lines run."
        },
        "texture.color": {
          "label": "Colour",
          "hint": "Own colours are the photo's or the gradient's; one ink is the palette's.",
          "options": {
            "own": "Own colours",
            "ink": "One ink"
          }
        }
      },
      "presets": {
        "horse": "Seven rows · Horse",
        "pepper": "Pen · Pepper",
        "helmet": "Wireframe · Helmet",
        "plant": "Flat · Monstera",
        "tube": "Cut paper · Tube",
        "tulip": "Dots · Tulip",
        "sneaker": "Five columns · Sneaker",
        "wave": "Contour · Wave",
        "silk": "Grain · Silk",
        "robot": "Pixels · Tin robot",
        "croissant": "Dither · Croissant",
        "pineapple": "Characters · Pineapple"
      }
    },
    "tracing-paper": {
      "name": "Tracing Paper",
      "description": "A sheet of tracing paper over most of the page, its edges in sight. What lies under it turns grey and soft, what lies over it is printed on it, and every sheet more is a layer deeper.",
      "inputs": {},
      "params": {
        "palette.preset": {
          "hint": "Only the ground follows; the paper has its own colour."
        },
        "trace.tone": {
          "label": "Stock",
          "options": {
            "grey": "Grey",
            "green": "Grey green",
            "warm": "Aged",
            "blue": "Grey blue",
            "white": "White"
          }
        },
        "trace.milk": {
          "label": "Haze",
          "hint": "Further right, it hides more of the page."
        },
        "trace.soft": {
          "label": "Softness",
          "hint": "How blurred the page is under it. The further off the sheet, the softer."
        },
        "trace.marks": {
          "label": "Scratches",
          "hint": "Scratches, fibres and dust."
        },
        "trace.wear": {
          "label": "Ink wear",
          "hint": "How much of the ink under it has rubbed off. For the words on top too, lay a last thin sheet over them."
        },
        "trace.tall": {
          "label": "Proportion",
          "hint": "How many times as high as it is wide. On a page its frame decides."
        }
      },
      "presets": {
        "grey": "Grey",
        "top": "A thin one",
        "deep": "Far off",
        "aged": "Old drawing",
        "white": "New and white"
      }
    },
    "photo-tiles": {
      "name": "Photo Tiles",
      "description": "A photo cut into a grid and printed in one or two inks. Some tiles stay in place, others turn into a detail, a negative or a flat colour.",
      "inputs": {
        "subject": "Photo"
      },
      "params": {
        "palette.preset": {
          "hint": "The ink, the second colour and the ground."
        },
        "tiles.columns": {
          "label": "Columns",
          "hint": "How many tiles across. The rows follow."
        },
        "tiles.change": {
          "label": "Changed",
          "hint": "How many tiles turn into a detail, a negative or a flat colour. 0 is the whole photo."
        },
        "tiles.gap": {
          "label": "Gap",
          "hint": "How much ground shows between tiles."
        },
        "tiles.method": {
          "label": "Method",
          "options": {
            "grit": "Offset grit",
            "copier": "Photocopy",
            "newsprint": "Coarse dots",
            "stipple": "Stipple",
            "laid": "Engraved lines"
          }
        },
        "tiles.tone": {
          "label": "Ink",
          "hint": "Further right there is more ink, further left more paper."
        },
        "tiles.cut": {
          "label": "Cut",
          "hint": "Even cells, uneven ones, or the whole photo again in every cell.",
          "options": {
            "even": "Even",
            "uneven": "Uneven",
            "repeat": "Repeated"
          }
        }
      },
      "presets": {
        "runner": "Runner · five across",
        "swimmer": "Swimmer · blue",
        "dancer": "Dancer · two across",
        "wave": "Wave · fine grid",
        "crowd": "Repeated · runner",
        "uneven": "Uneven · staircase"
      }
    },
    "construction": {
      "name": "Construction Lines",
      "description": "Draws the layout's own structure: edges, nodes, dimensions or rays, all worked out from the elements on the page. When an element moves, the lines follow.",
      "inputs": {},
      "params": {
        "palette.preset": {
          "hint": "The lines take their colour from the palette."
        },
        "lines.style": {
          "label": "Style",
          "options": {
            "edges": "Edges",
            "nodes": "Nodes",
            "measure": "Dimensions",
            "rays": "Rays"
          }
        },
        "lines.count": {
          "label": "Elements",
          "hint": "How many elements get lines, from the largest down."
        },
        "lines.reach": {
          "label": "Reach",
          "hint": "How far the lines run past the elements. 1 is to the edge of the page."
        },
        "lines.weight": {
          "label": "Line width"
        },
        "lines.color": {
          "label": "Colour",
          "options": {
            "accent": "Accent",
            "ink": "Ink",
            "secondary": "Secondary"
          }
        },
        "lines.numbers": {
          "label": "Numbers",
          "hint": "The real places, sizes or angles, in page pixels and degrees."
        }
      },
      "presets": {
        "edges": "Edges",
        "nodes": "Nodes",
        "measure": "Dimensions",
        "rays": "Rays"
      }
    },
    "drawing": {
      "name": "Drawing",
      "description": "Small pictures in torn paper, oil pastel, ink, felt pen and poster paint, already cut out, to lay on the page.",
      "inputs": {},
      "params": {
        "palette.preset": {
          "hint": "Only the ground follows; a drawing has its own colours."
        },
        "drawing.kind": {
          "label": "Picture",
          "options": {
            "diver": "Diver",
            "cyclist": "Cyclist",
            "trumpeter": "Trumpeter",
            "hug": "Two people hugging",
            "tightrope": "Tightrope walker",
            "umbrella": "Person with an umbrella",
            "whale": "Whale",
            "crow": "Crow",
            "crab": "Crab",
            "fishbone": "Fish with its bones",
            "record-player": "Record player",
            "bottle": "Bottle and glass",
            "alarm-clock": "Alarm clock",
            "shout": "Shouting",
            "lion": "Lion",
            "crocodile": "Crocodile",
            "spider": "Spider",
            "snail": "Snail",
            "dinosaur": "Dinosaur",
            "telephone": "Telephone",
            "mug": "Mug",
            "cake": "Cake",
            "faller": "Falling",
            "dancers": "Dancing couple",
            "sofa": "Carrying a sofa",
            "radish-hug": "Hugging a radish",
            "tuba": "Tuba player",
            "fig": "Fig",
            "poppy": "Poppy",
            "tick": "Tick",
            "cross": "Cross",
            "loop-arrow": "Looping arrow",
            "speech-bubble": "Speech bubble",
            "frame": "Frame",
            "asterisk": "Asterisk",
            "ring": "Ring"
          }
        }
      },
      "presets": {
        "diver": "Diver",
        "cyclist": "Cyclist",
        "trumpeter": "Trumpeter",
        "hug": "Two people hugging",
        "tightrope": "Tightrope walker",
        "umbrella": "Person with an umbrella",
        "whale": "Whale",
        "crow": "Crow",
        "crab": "Crab",
        "fishbone": "Fish with its bones",
        "record-player": "Record player",
        "bottle": "Bottle and glass",
        "alarm-clock": "Alarm clock",
        "shout": "Shouting",
        "lion": "Lion",
        "crocodile": "Crocodile",
        "spider": "Spider",
        "snail": "Snail",
        "dinosaur": "Dinosaur",
        "telephone": "Telephone",
        "mug": "Mug",
        "cake": "Cake",
        "faller": "Falling",
        "dancers": "Dancing couple",
        "sofa": "Carrying a sofa",
        "radish-hug": "Hugging a radish",
        "tuba": "Tuba player",
        "fig": "Fig",
        "poppy": "Poppy",
        "tick": "Tick",
        "cross": "Cross",
        "loop-arrow": "Looping arrow",
        "speech-bubble": "Speech bubble",
        "frame": "Frame",
        "asterisk": "Asterisk",
        "ring": "Ring"
      }
    },
    "cut-card": {
      "name": "Cut Card",
      "description": "A translucent card cut by hand into a shape. Large type under it shows through as one pale colour.",
      "inputs": {},
      "params": {
        "palette.preset": {
          "hint": "Only the ground follows; the card has its own colour."
        },
        "card.shape": {
          "label": "Shape",
          "hint": "With Free cut, every seed is another shape.",
          "options": {
            "free": "Free cut",
            "stairs": "Stairs",
            "step": "Step",
            "flag": "Flag",
            "comb": "Comb",
            "bite": "Bite"
          }
        },
        "card.tall": {
          "label": "Proportion",
          "hint": "How many times as high as it is wide. On a page its frame decides."
        },
        "card.crooked": {
          "label": "Crooked",
          "hint": "At 0 it was cut along a ruler."
        },
        "card.stock": {
          "label": "Stock",
          "options": {
            "corrugated": "Corrugated",
            "board": "Recycled board",
            "smooth": "Smooth card"
          }
        },
        "card.color": {
          "label": "Colour",
          "options": {
            "brown": "Brown",
            "grey": "Grey",
            "white": "White",
            "black": "Black",
            "red": "Red",
            "yellow": "Yellow",
            "green": "Green",
            "blue": "Blue"
          }
        },
        "card.clear": {
          "label": "Show-through",
          "hint": "How clearly the page under the card shows: pale on a dark card, dark on a light one."
        }
      },
      "presets": {
        "free": "Free cut",
        "stairs": "Stairs",
        "step": "Step",
        "flag": "Flag",
        "comb": "Comb",
        "bite": "Bite"
      }
    },
    "overlay-sheet": {
      "name": "Overlay Sheet",
      "description": "A smaller translucent sheet over the page, with the same content in another layout.",
      "inputs": {
        "title": "Title",
        "latin": "Subtitle",
        "list": "Rows",
        "note": "Small print",
        "mark": "Large mark"
      },
      "params": {
        "palette.preset": {
          "hint": "The colour of the type and the ground."
        },
        "sheet.follow": {
          "label": "Follow the page",
          "hint": "What is left empty takes the page’s own words, and changes with them."
        },
        "sheet.thick": {
          "label": "Thickness",
          "hint": "A thicker sheet has a heavier edge and shadow, and softens the page more.",
          "options": {
            "thin": "Thin",
            "medium": "Medium",
            "thick": "Thick"
          }
        },
        "sheet.cover": {
          "label": "Cover",
          "hint": "More paper to the right, clearer to the left."
        },
        "sheet.soft": {
          "label": "Softness",
          "hint": "How soft the page looks through the sheet."
        },
        "sheet.stock": {
          "label": "Stock",
          "options": {
            "white": "White",
            "warm": "Warm",
            "cool": "Cool"
          }
        },
        "sheet.type": {
          "label": "Type",
          "options": {
            "ink": "Dark",
            "accent": "Accent"
          }
        }
      },
      "presets": {
        "follow": "Follow the page",
        "timetable": "Timetable · Fifty Metres",
        "inventory": "Inventory · Found"
      }
    },
    "photo-print": {
      "name": "Photo Print",
      "description": "Prints a photo in ink: dots, flat colours, a wash or a photocopy. By default the page’s paper decides.",
      "inputs": {
        "subject": "Photo"
      },
      "params": {
        "palette.preset": {
          "hint": "The ink, the second ink and the ground."
        },
        "print.method": {
          "label": "Method",
          "hint": "By the paper: a photo is printed the way the page’s paper is.",
          "options": {
            "paper": "By the paper",
            "duotone": "Duotone",
            "stipple": "Stipple",
            "grit": "Offset grit",
            "spiral": "One line",
            "riso": "Riso",
            "xuan": "Ink wash",
            "map": "Flat colours",
            "newsprint": "Coarse dots",
            "copier": "Photocopy",
            "cotton": "Letterpress",
            "paste": "Paste-up",
            "screen": "Screen print",
            "board": "Board print",
            "black": "Light ink",
            "laid": "Engraved lines",
            "corrugated": "Box print",
            "thermal": "Thermal",
            "carbon": "Carbon copy",
            "blueprint": "Blueprint",
            "form": "Dot matrix",
            "gold": "Gold wash",
            "pearl": "Fine dots"
          }
        },
        "print.area": {
          "label": "Area",
          "hint": "The whole photo, or its subject alone. Auto: only letterpress, screen print, black card and blueprint take the subject alone.",
          "options": {
            "auto": "Auto",
            "whole": "Whole",
            "subject": "Subject"
          }
        },
        "print.tone": {
          "label": "Ink",
          "hint": "More ink to the right, more bare paper to the left."
        },
        "print.cell": {
          "label": "Dot size",
          "hint": "The size of the dots, the grain and the slips between plates; for the methods drawn in lines, how far apart the lines are."
        },
        "print.move": {
          "label": "Movement",
          "hint": "The photo is dragged this way, as if the camera moved.",
          "options": {
            "still": "Still",
            "across": "Across",
            "down": "Down",
            "rising": "Rising",
            "falling": "Falling"
          }
        },
        "print.second": {
          "label": "Second ink",
          "hint": "Riso and letterpress: what is close to the accent in the photo takes a second ink. Duotone: it colours the middle tones."
        }
      },
      "presets": {
        "swimmer": "Riso · Swimmer",
        "stair": "Photocopy · Stair",
        "dancer": "Screen print · Dancer",
        "ridges": "Flat colours · Ridges",
        "pebbles": "Coarse dots · Pebbles",
        "cloth": "Ink wash · Red cloth",
        "night-boat": "Paste-up · Night boat",
        "umbrella": "Letterpress · Umbrella in snow",
        "moving": "Duotone · Movement",
        "grains": "Stipple · Dancer",
        "grit": "Offset grit · runner",
        "one-line": "One line · Red cloth"
      }
    },
  }
}
