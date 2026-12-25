'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { BookOpen, CheckCircle2, Loader2, Lock, Sparkles } from 'lucide-react'
import { fetchCourse, purchaseCourse } from '@/api/courses'
import { AvatarImage } from '@/components/AvatarImage'
import { useToast } from '@/components/Toast'
import { useAuth } from '@/context/AuthContext'
import { PageShell } from '@/components/social/PageShell'
import type { CourseView } from '@/types/course'
import './Courses.css'

function priceLabel(price: number) {
  return price === 0 ? '免费' : `${price} 火花`
}

export function CourseDetailPage() {
  const params = useParams<{ id: string }>()
  const id = Array.isArray(params?.id) ? params.id[0] : (params?.id ?? '')
  const { user, loading: authLoading, requestSignIn } = useAuth()
  const { toast } = useToast()
  const [course, setCourse] = useState<CourseView | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [buying, setBuying] = useState(false)

  useEffect(() => {
    if (authLoading || !id) return
    let cancelled = false
    setLoading(true)
    setError('')
    void fetchCourse(id)
      .then((data) => {
        if (!cancelled) setCourse(data)
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : '课程加载失败')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [authLoading, id, user?.id])

  const buy = async () => {
    if (!course || buying) return
    if (!user) {
      requestSignIn({ onSuccess: () => undefined })
      return
    }
    setBuying(true)
    try {
      const next = await purchaseCourse(course.id)
      setCourse(next)
      toast(course.price === 0 ? '已报名，开始学习吧' : `已解锁课程，支付 ${course.price} 火花`)
    } catch (e) {
      toast(e instanceof Error ? e.message : '解锁失败，请稍后重试')
    } finally {
      setBuying(false)
    }
  }

  const actionLabel = !user
    ? '登录后解锁'
    : buying
      ? '处理中…'
      : course?.price === 0
        ? '免费报名'
        : `支付 ${course?.price ?? 0} 火花解锁`

  return (
    <PageShell title="课程详情" backFallback="/courses">
      <div className="course-detail">
        {loading ? (
          <div className="courses-loading">
            <Loader2 size={18} className="animate-spin" aria-hidden />
            正在加载课程…
          </div>
        ) : error ? (
          <div className="courses-error">{error}</div>
        ) : !course ? (
          <div className="courses-error">课程不存在或已下架</div>
        ) : (
          <>
            <section className="course-detail__hero">
              <div className="course-detail__cover">
                {course.coverUrl ? (
                  <img src={course.coverUrl} alt="" />
                ) : (
                  <BookOpen size={58} strokeWidth={1.3} aria-hidden />
                )}
              </div>
              <div className="course-detail__head">
                <div className="course-detail__badges">
                  <span className={`course-pill${course.price === 0 ? ' course-pill--free' : ' course-pill--paid'}`}>
                    {course.price === 0 ? <Sparkles size={12} aria-hidden /> : null}
                    {priceLabel(course.price)}
                  </span>
                  {course.official ? <span className="course-pill course-pill--official">官方课程</span> : null}
                  {course.industryName || course.category ? (
                    <span className="course-pill">{course.industryName || course.category}</span>
                  ) : null}
                  {course.owned ? <span className="course-pill">我的课程</span> : null}
                  {course.purchased && course.price > 0 ? (
                    <span className="course-pill course-pill--free">
                      <CheckCircle2 size={12} aria-hidden />
                      已解锁
                    </span>
                  ) : null}
                  {course.locked ? (
                    <span className="course-pill">
                      <Lock size={12} aria-hidden />
                      未解锁
                    </span>
                  ) : null}
                </div>
                <h1 className="course-detail__title">{course.title}</h1>
                {course.summary ? <p className="course-detail__summary">{course.summary}</p> : null}
                <div className="course-detail__author">
                  {course.official ? null : <AvatarImage src={course.authorAvatar} alt="" />}
                  <span>{course.authorName}</span>
                  <span>·</span>
                  <span>{course.price === 0 ? '免费课程' : '付费课程'}</span>
                  {course.provider ? (
                    <>
                      <span>·</span>
                      <span>来源：{course.provider}</span>
                    </>
                  ) : null}
                </div>
              </div>
            </section>

            {course.locked ? (
              <section className="course-lock">
                <h2 className="course-lock__title">
                  <Lock size={18} aria-hidden />
                  付费内容已锁定
                </h2>
                <p>
                  解锁后可查看完整课程介绍与视频内容。课程价格为 {course.price} 火花，支付后立即解锁，收入归作者所有。
                </p>
                <div className="course-detail__actions">
                  <button
                    type="button"
                    className="s-btn s-btn--primary"
                    disabled={buying}
                    onClick={() => void buy()}
                  >
                    {buying ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
                    {actionLabel}
                  </button>
                  {!user ? (
                    <span className="course-editor__status">登录后即可使用火花解锁课程</span>
                  ) : null}
                </div>
              </section>
            ) : (
              <>
                <section className="course-detail__content">
                  {course.videoUrl ? (
                    <video controls playsInline preload="metadata" src={course.videoUrl} />
                  ) : null}
                  {course.description ? (
                    <p className="course-detail__text">{course.description}</p>
                  ) : (
                    <p className="course-detail__text">这门课程以视频内容为主，点击上方视频开始学习。</p>
                  )}
                  {course.externalUrl ? (
                    <div className="course-detail__actions">
                      <a
                        className="s-btn s-btn--primary"
                        href={course.externalUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        前往官方平台免费学习 ↗
                      </a>
                      <span className="course-editor__status">
                        课程由 {course.provider || '官方平台'} 提供，将在新窗口打开
                      </span>
                    </div>
                  ) : null}
                </section>
                {course.price === 0 && !course.official && !course.owned && !course.purchased ? (
                  <div className="course-detail__actions">
                    <button
                      type="button"
                      className="s-btn s-btn--primary"
                      disabled={buying}
                      onClick={() => void buy()}
                    >
                      {buying ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
                      {actionLabel}
                    </button>
                    <span className="course-editor__status">免费课程，报名后可随时回来学习</span>
                  </div>
                ) : null}
              </>
            )}
          </>
        )}
      </div>
    </PageShell>
  )
}
