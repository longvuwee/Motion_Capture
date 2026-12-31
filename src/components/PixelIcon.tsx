/** Each "#" is one pixel. */
const ICONS = {
  github: `
......######......
....##########....
...############...
..##############..
.###..........###.
.###..........###.
####..........####
###............###
###............###
###............###
####..........####
####..........####
.####........####.
.##.###....######.
..##.......#####..
...##......####...
....###....###....
..................`,
  linkedin: `
.################.
##################
##################
###..#############
###..#############
##################
###..##..#...#####
###..##.......####
###..##...##..####
###..##..###..####
###..##..###..####
###..##..###..####
###..##..###..####
###..##..###..####
##################
##################
##################
.################.`,
  play: `
.##.......
.####.....
.######...
.########.
.#########
.#########
.########.
.######...
.####.....
.##.......`,
  pause: `
.###..###.
.###..###.
.###..###.
.###..###.
.###..###.
.###..###.
.###..###.
.###..###.
.###..###.
.###..###.`,
  previous: `
..........
##......##
##....####
##..######
##.#######
##.#######
##..######
##....####
##......##
..........`,
  next: `
..........
##......##
####....##
######..##
#######.##
#######.##
######..##
####....##
##......##
..........`,
  volume: `
....##....
...###..#.
######...#
######.#.#
######.#.#
######.#.#
######.#.#
######...#
...###..#.
....##....`,
}

function draw(art: string) {
  const rows = art.trim().split('\n')
  const path = rows.flatMap((row, y) => [...row.matchAll(/#+/g)].map((run) => `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`))
  return { size: rows[0].length, path: path.join('') }
}

const drawn = Object.fromEntries(Object.entries(ICONS).map(([name, art]) => [name, draw(art)]))

export type IconName = keyof typeof ICONS

/** An 8-bit icon in the text color. `scale` is how many CSS pixels wide each of its pixels is. */
const PixelIcon = ({ name, scale = 2 }: { name: IconName; scale?: number }) => {
  const { size, path } = drawn[name]
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      width={size * scale}
      height={size * scale}
      fill="currentColor"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d={path} />
    </svg>
  )
}

export default PixelIcon
