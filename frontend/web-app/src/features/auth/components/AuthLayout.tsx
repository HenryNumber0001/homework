import type { PropsWithChildren, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import styled from 'styled-components'

interface AuthLayoutProps extends PropsWithChildren {
  title: string
  description: string
  footer?: ReactNode
}

const AuthCard = styled.section`
  position: relative;
  isolation: isolate;

  &::before,
  &::after {
    content: '';
    position: absolute;
    inset: -6px;
    border-radius: 20px;
    pointer-events: none;
  }

  &::before {
    z-index: -1;
    background: linear-gradient(-45deg, #e81cff, #40c9ff);
    transition: transform 0.8s cubic-bezier(0.175, 0.885, 0.32, 1.275);
  }

  &::after {
    z-index: -20;
    //filter: blur(20px);
    opacity: 20;
    background: linear-gradient(-45deg, #fc00ff 0%, #00dbde 100%);
    //transform: translate3d(0, 0, 0) scale(0.95);
    
  }

  &:hover::before {
    transform: rotate(-180deg);
  }

  &:hover::after {
    filter: blur(10px);
  }
`

export function AuthLayout({ title, description, children, footer, }: AuthLayoutProps) {
  return (
    <main className="relative isolate flex min-h-screen justify-center items-center overflow-hidden bg-black px-5 py-10">
      <AuthCard className="z-10 w-full max-w-md">
        <div className="rounded-2xl bg-black p-6 text-white sm:p-8">
          <Link to="/login" className="mb-6 flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-xl bg-amber-400 text-lg font-black text-white">
              H
            </span>
            <span className="text-lg font-extrabold">HomeWork</span>
          </Link>

          <p className="text-2xl font-extrabold">{title}</p>
          <p className="mt-2 text-sm leading-6 text-zinc-300">{description}</p>

          <div className="mt-6 rounded-xl bg-linear-to-r from-blue-500 to-purple-500  p-4  sm:p-5">
            {children}
            {footer ? (
              <div className="mt-6 border-t border-line pt-5 text-center text-sm text-white">
                {footer}
              </div>
            ) : null}
          </div>
        </div>
      </AuthCard>
    </main>
  )
}
