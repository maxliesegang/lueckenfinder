/** Short confirmations and errors that belong to no particular place. */
export function StatusToast({ message }: { message: string }) {
  return (
    <div className="status-toast" role="status" aria-live="polite">
      {message && <p>{message}</p>}
    </div>
  );
}
