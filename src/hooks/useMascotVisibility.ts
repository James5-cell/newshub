import { safeStorage } from "@shared/storage"
import { atomWithStorage, createJSONStorage } from "jotai/utils"
import { compactReaderQuery } from "~/styles/breakpoints"
import { useMedia } from "~/hooks/useClientUtils"

const preference = atomWithStorage<boolean | null>(
  "newshub-mascot-hidden",
  null,
  createJSONStorage(() => safeStorage),
  { getOnInit: true },
)

export function useMascotVisibility() {
  const compact = useMedia(compactReaderQuery)
  const [hidden, setHidden] = useAtom(preference)
  return [hidden ?? compact, setHidden] as const
}
