export function Mark({className=""}:{className?:string}) {
  return <svg aria-hidden="true" className={className} width="36" height="36" viewBox="0 0 40 40" fill="currentColor">
    <path d="M18 2 3 11v17l6 3.5V14l9-5.2zM22 2v7l9 5.2v10.4l6 3.4V11zM12 33.5l6 3.5 3.5 1.5L36 30l-6-3.6-9.5 5.5z"/>
    <path d="m12 16 8-4.5 8 4.6-8 4.6zm0 3.6 6.4 3.8V28L12 24.4z" fill="var(--ochre)"/>
    <path d="M22 28v-4.6l6-3.8v4.8z"/>
  </svg>
}
export function Brand(){return <span className="brand"><Mark/>AgriCycle</span>}
