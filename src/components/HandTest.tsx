import { gestureFor } from '../data/gestures'
import type { HandCamera } from '../hooks/useHandCamera'
import { useHandTest } from '../hooks/useHandTest'
import GestureAnimation from './GestureAnimation'

const button = 'h-10 rounded-full border border-white/30 px-4 text-sm font-semibold hover:border-white active:scale-97'

/** Asks for each motion in turn and shows what the site took it for. Only in the popup while developing. */
const HandTest = ({ camera }: { camera: Pick<HandCamera, 'frame' | 'watch'> }) => {
  const { current, results, start, save } = useHandTest(camera)

  if (current) {
    return (
      <div className="mt-3 flex min-h-26 items-center gap-4 border-t border-white/15 pt-3" aria-live="polite">
        {current.wanted ? (
          <>
            <GestureAnimation gesture={gestureFor(current.wanted)} />
            <div>
              <p className="text-xs tabular-nums">
                {current.index + 1} of {current.total}
              </p>
              <p className="text-2xl leading-tight">{gestureFor(current.wanted).name}</p>
              <p className={`text-sm ${current.doing ? 'text-light' : ''}`}>
                {current.doing ? 'Do it now, once' : 'Get ready: open your hand'}
              </p>
            </div>
          </>
        ) : (
          <p className="text-sm">Finishing up</p>
        )}
      </div>
    )
  }

  const rows = results.map(({ wanted, seen }) => ({ wanted, seen, right: seen.length === 1 && seen[0] === wanted }))
  return (
    <div className="mt-3 border-t border-white/15 pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={start} className={button}>
          {rows.length > 0 ? 'Test again' : 'Test my motions'}
        </button>
        {rows.length > 0 && (
          <button type="button" onClick={save} className={button}>
            Save recording
          </button>
        )}
      </div>
      {rows.length > 0 && (
        <>
          <p className="mt-3 text-lg leading-tight">
            {rows.filter(({ right }) => right).length} of {rows.length} right
          </p>
          <table className="mt-2 w-full text-left text-xs">
            <thead>
              <tr>
                <th className="py-1 pr-3">Asked for</th>
                <th className="py-1">The site saw</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ wanted, seen, right }, i) => (
                <tr key={i} className={`border-t border-white/15 ${right ? '' : 'text-light'}`}>
                  <td className="py-1 pr-3">{gestureFor(wanted).name}</td>
                  <td className="py-1">
                    {right ? 'Same' : seen.map((type) => gestureFor(type).name).join(', then ') || 'Nothing'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  )
}

export default HandTest
