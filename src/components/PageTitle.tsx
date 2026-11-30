export function PageTitle({ title, id }: { title: string; id?: string }) {
  return (
    <h1 id={id} className="text-3xl font-semibold tracking-tight text-slate-900">
      {title}
    </h1>
  )
}
