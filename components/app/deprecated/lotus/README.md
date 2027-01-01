# The lotus (deprecated)

Lelanea's signature picture until t-210 (1 January 2027), when the torus took its
place (`components/app/ui/torus-figure.tsx`, `components/app/ui/brand-mark.tsx`).
It is kept so it can be looked at or brought back. **Nothing live may import from
here**, and `tests/unit/components/app/deprecated/archive.test.ts` fails if
something does.

| What                   | Where                                                                                           |
| ---------------------- | ----------------------------------------------------------------------------------------------- |
| The flower in light    | `dot-lotus.tsx`, its geometry, painter and strapline                                            |
| The closing flower     | `pond-bloom.tsx`                                                                                |
| The small mark         | `lotus-mark.tsx`                                                                                |
| The 3D water lily      | `lotus.tsx` and the `lotus-*.ts` files beside it                                                |
| The light-mode sky     | `lotus-sky.tsx`, `lotus-sky.module.css`                                                         |
| Still images and icons | `assets/`, `assets/icons/`                                                                      |
| The generator          | `scripts/app/deprecated/` (`npm run lotus:assets`), which writes only here                      |
| Colours                | `--color-lotus-*` (still used by the ripples), `--dot-*` and `--sky-*` in `app/brand-theme.css` |

**To show it again**, copy the files it needs from `assets/` to `public/`: the
components load them from the site's root (`/dot-lotus.svg`,
`/dot-lotus-mark.svg`, `/lotus-anim-*.svg`). The app's opening cover with the
lotus in it is `components/app/shell/entry-bloom.tsx` at commit `811165da1`.
