import { useSearchParams } from 'react-router-dom';

/** Which entry is open beside a list, kept in the address. Back closes it, and the filters stay. */
export function useOpenId(name: string): [number | null, (id: number) => void, () => void] {
  const [params, setParams] = useSearchParams();
  const id = Number(params.get(name));
  const change = (value: string | null, replace: boolean) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(name, value);
        else next.delete(name);
        return next;
      },
      { replace },
    );
  return [Number.isInteger(id) && id > 0 ? id : null, (next) => change(String(next), false), () => change(null, true)];
}
