import type { FixedColumnID } from "@shared/types"
import { useLocation } from "@tanstack/react-router"
import { NavBar } from "../navbar"
import { Dnd } from "./dnd"
import { currentColumnIDAtom } from "~/atoms"
import { usePageMeta } from "~/hooks/useClientUtils"

export function Column({ id }: { id: FixedColumnID }) {
  const [currentColumnID, setCurrentColumnID] = useAtom(currentColumnIDAtom)
  const location = useLocation()
  useEffect(() => {
    setCurrentColumnID(id)
  }, [id, setCurrentColumnID])

  const canonicalPath = location.pathname === "/" ? "/" : `/c/${id}`
  usePageMeta({
    title: `NewsHub | ${metadata[id].name}`,
    canonicalPath,
  })

  return (
    <>
      <h1 className="sr-only">
        NewsHub —
        {metadata[id].name}
        {" "}
        实时科技与开发者新闻聚合
      </h1>
      <div className="column-navigation flex justify-center md:hidden mb-2">
        <NavBar />
      </div>
      {id === currentColumnID && <Dnd key={id} />}
    </>
  )
}
