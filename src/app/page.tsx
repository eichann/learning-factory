"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/toast";
import {
  COURSE_KEY,
  CourseContext,
  Locked,
  message,
  post,
  type Course,
  type Home,
} from "./_study/api";
import { Loading, StudyShell, Trouble, type Place } from "./_study/shell";
import { HomeScreen } from "./_study/home";
import { ExamsScreen } from "./_study/exams";
import { ExamSession } from "./_study/exam-session";
import { ExamResultScreen } from "./_study/exam-result";
import { RecordsScreen } from "./_study/records";
import { BookScreen, ReadScreen } from "./_study/read";
import { Diagnosed, Exercise } from "./_study/exercise";

/** 画面の切り替えは URL の # で行う（戻るボタンが効き、スマホでそのまま開き直せる） */
function useHash() {
  const [hash, set] = React.useState<string>();
  React.useEffect(() => {
    const read = () => {
      set(location.hash.slice(1));
      window.scrollTo(0, 0);
    };
    read();
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, []);
  return hash;
}

function Login({ onError }: { onError: (m: string) => void }) {
  const [password, type] = React.useState("");
  return (
    <form
      className="mx-auto flex max-w-sm flex-col gap-3 pt-16"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await post({ type: "home" }, password);
          location.reload();
        } catch {
          onError("接続先とパスワードを確認してください。");
        }
      }}
    >
      <label htmlFor="password" className="font-bold">
        パスワード
      </label>
      <input
        id="password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => type(e.target.value)}
        className="min-h-tap rounded-md border border-line-strong bg-surface px-3 text-base"
      />
      <Button type="submit">ログイン</Button>
    </form>
  );
}

export default function App() {
  const hash = useHash();
  const [courses, setCourses] = React.useState<Course[]>();
  const [book, setBook] = React.useState("");
  const [locked, lock] = React.useState(false);
  const [error, fail] = React.useState("");
  React.useEffect(() => {
    // 先に認証の Cookie を受け取る（図の読み込みに使う）。資格の一覧もここで受け取る
    post<Home>({ type: "home" }).then(
      (h) => {
        setCourses(h.courses);
        const saved = localStorage.getItem(COURSE_KEY);
        setBook(
          h.courses.some((c) => c.id === saved)
            ? (saved ?? "")
            : (h.courses[0]?.id ?? ""),
        );
      },
      (e) => (e instanceof Locked ? lock(true) : fail(message(e))),
    );
  }, []);
  const choose = React.useCallback((id: string) => {
    localStorage.setItem(COURSE_KEY, id);
    setBook(id);
  }, []);
  const ctx = React.useMemo(
    () => ({ book, courses: courses ?? [], choose }),
    [book, courses, choose],
  );

  if (locked)
    return (
      <main className="min-h-dvh bg-bg px-4 text-ink">
        {error && <Trouble message={error} />}
        <Login onError={fail} />
      </main>
    );
  if (error && !courses)
    return (
      <main className="mx-auto max-w-content px-4 pt-10">
        <Trouble message={error} retry={() => location.reload()} />
      </main>
    );
  if (!courses || hash === undefined) return <Loading />;

  const [page, a, b] = hash.split("/");
  // 模試を解いている間は、ナビを出さず問題だけにする
  const screen: [Place, React.ReactNode] | React.ReactNode =
    page === "exam-session" ? (
      <ExamSession key={a} session={a} />
    ) : page === "exams" || page === "exam" ? (
      ["exams", <ExamsScreen key={book} />]
    ) : page === "exam-result" ? (
      ["exams", <ExamResultScreen key={a} session={a} />]
    ) : page === "records" ? (
      ["records", <RecordsScreen />]
    ) : page === "book" ? (
      ["book", <BookScreen key={book} />]
    ) : page === "read" ? (
      ["book", <ReadScreen key={hash} book={a} id={b} />]
    ) : page === "diagnosis" || page === "review" ? (
      ["other", <Exercise key={page + book} mode={page} />]
    ) : page === "fix" ? (
      ["other", <Exercise key={hash} mode="fix" book={a} goal={b} />]
    ) : page === "result" ? (
      ["other", <Diagnosed key={book} />]
    ) : (
      ["home", <HomeScreen key={book} />]
    );
  return (
    <CourseContext.Provider value={ctx}>
      <Toaster>
        {Array.isArray(screen) ? (
          <StudyShell place={screen[0]}>{screen[1]}</StudyShell>
        ) : (
          screen
        )}
      </Toaster>
    </CourseContext.Provider>
  );
}
