/** Something to know before going on, in the flow of the page. */
export default function Notice({ children, action, role }) {
  return (
    <div className="notice" role={role}>
      <div>{children}</div>
      {action}
    </div>
  )
}
