import { useEffect, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { watermarkTile, watermarkTime } from '../domain/watermark'

/**
 * 로그인한 사용자의 이름·사번·시각을 화면 전체에 옅게 깐다 (#108). 클릭·입력은 아래로 그대로 지나간다.
 * 로그인 전에는 그리지 않는다. 모달(<dialog>)은 맨 위 레이어라 Modal 이 자기 안에 한 번 더 그린다.
 */
export function Watermark() {
  const { user } = useAuth()
  const [now, setNow] = useState(() => new Date())
  // 매 분 0초에 맞춰 바꾼다. 화면·모달 워터마크가 같은 시각을 보여 줘야 겹쳐도 한 겹으로 보인다.
  useEffect(() => {
    if (!user) return
    let timer: ReturnType<typeof setTimeout>
    const tick = () => {
      setNow(new Date())
      timer = setTimeout(tick, 60_000 - Date.now() % 60_000)
    }
    timer = setTimeout(tick, 60_000 - Date.now() % 60_000)
    return () => clearTimeout(timer)
  }, [user])
  if (!user) return null
  return <div className="watermark" aria-hidden="true" style={{ backgroundImage: watermarkTile([`${user.name} ${user.id}`, watermarkTime(now)]) }} />
}
