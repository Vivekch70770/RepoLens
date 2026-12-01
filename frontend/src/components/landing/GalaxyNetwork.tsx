type GalaxyNode = {
  id: string
  label: string
  x: number
  y: number
  radius: number
  core?: boolean
}

const NODES: GalaxyNode[] = [
  { id: 'app', label: 'app.py', x: 310, y: 242, radius: 8, core: true },
  { id: 'router', label: 'router.py', x: 205, y: 137, radius: 5.5 },
  { id: 'auth', label: 'auth.ts', x: 425, y: 126, radius: 5 },
  { id: 'models', label: 'models.py', x: 454, y: 282, radius: 6 },
  { id: 'cache', label: 'cache.go', x: 341, y: 369, radius: 4.5 },
  { id: 'test', label: 'test_app.py', x: 148, y: 310, radius: 4 },
  { id: 'utils', label: 'utils.py', x: 224, y: 407, radius: 4 },
  { id: 'db', label: 'db.py', x: 540, y: 198, radius: 4.5 },
  { id: 'types', label: 'types.ts', x: 520, y: 394, radius: 4 },
]

const EDGES: [string, string][] = [
  ['app', 'router'], ['app', 'auth'], ['app', 'test'], ['app', 'utils'],
  ['router', 'models'], ['auth', 'models'], ['auth', 'cache'],
  ['models', 'db'], ['models', 'types'], ['cache', 'types'],
  ['test', 'router'], ['utils', 'cache'], ['db', 'auth'],
]

const STARS = [
  [42, 105, 1], [92, 250, 1.2], [113, 65, 0.8], [126, 419, 0.8],
  [167, 224, 0.7], [183, 82, 0.9], [266, 61, 0.8], [282, 176, 0.8],
  [292, 464, 1], [337, 85, 0.7], [363, 310, 0.8], [388, 447, 0.9],
  [444, 67, 1], [476, 166, 0.7], [489, 335, 1.1], [556, 87, 0.8],
  [577, 245, 0.8], [574, 450, 0.7], [62, 365, 0.8], [247, 286, 0.7],
  [402, 212, 0.7], [514, 475, 0.9], [319, 142, 0.7], [102, 158, 0.7],
]

function nodeFor(id: string) {
  return NODES.find((node) => node.id === id)!
}

export function GalaxyNetwork() {
  return (
    <svg
      className="lp-galaxy-network"
      viewBox="0 0 620 500"
      role="img"
      aria-label="Illustrative dependency network connecting source modules"
    >
      <defs>
        <radialGradient id="galaxy-core">
          <stop offset="0" stopColor="#fff" stopOpacity=".34" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g className="lp-galaxy-stars" aria-hidden="true">
        {STARS.map(([x, y, radius], index) => (
          <circle
            key={index}
            cx={x}
            cy={y}
            r={radius}
            className="lp-galaxy-star"
            style={{ animationDelay: `${-(index % 9) * 0.7}s` }}
          />
        ))}
      </g>
      <g className="lp-galaxy-edges" aria-hidden="true">
        {EDGES.map(([from, to], index) => {
          const source = nodeFor(from)
          const target = nodeFor(to)
          const bend = index % 2 === 0 ? 20 : -20
          const middleX = (source.x + target.x) / 2
          const middleY = (source.y + target.y) / 2 + bend
          return (
            <path
              key={`${from}-${to}`}
              d={`M${source.x},${source.y} Q${middleX},${middleY} ${target.x},${target.y}`}
              className="lp-galaxy-edge"
              style={{ animationDelay: `${-(index % 7) * 0.5}s` }}
            />
          )
        })}
      </g>
      <g className="lp-galaxy-nodes">
        {NODES.map((node) => (
          <g key={node.id} className={`lp-galaxy-node${node.core ? ' lp-galaxy-node-core' : ''}`}>
            {node.core && <circle cx={node.x} cy={node.y} r="42" fill="url(#galaxy-core)" />}
            <circle className="lp-galaxy-node-halo" cx={node.x} cy={node.y} r={node.radius * 2.6} />
            <circle className="lp-galaxy-node-dot" cx={node.x} cy={node.y} r={node.radius} />
            <text x={node.x + node.radius + 9} y={node.y + 3}>{node.label}</text>
          </g>
        ))}
      </g>
    </svg>
  )
}
