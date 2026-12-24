import type { ComponentType } from "react";
import type { List, ViewName } from "../../api/tasks";
import {
  CompletedIcon,
  DroppedIcon,
  InboxIcon,
  NextIcon,
  SomedayIcon,
  TodayIcon,
  UpcomingIcon,
  WaitingIcon,
} from "../../components/icons";

export type View = {
  id: ViewName;
  title: string;
  path: string;
  // g plus key goes to the view. For Completed, Dropped and the views with a
  // list, key alone also acts on the selected task: it completes or drops it, or
  // moves it to the list.
  key: string;
  icon: ComponentType<{ className?: string }>;
  // list is set for a view of one list's open tasks.
  list?: List;
  // closed is true for the views of tasks that are done with.
  closed?: boolean;
  emptyText: string;
};

// views lists every view, in sidebar order.
export const views: View[] = [
  {
    id: "inbox",
    title: "Inbox",
    path: "/inbox",
    key: "i",
    icon: InboxIcon,
    list: "inbox",
    emptyText: "Nothing in your Inbox.",
  },
  {
    id: "today",
    title: "Today",
    path: "/today",
    key: "t",
    icon: TodayIcon,
    emptyText: "Nothing for today.",
  },
  {
    id: "upcoming",
    title: "Upcoming",
    path: "/upcoming",
    key: "u",
    icon: UpcomingIcon,
    emptyText: "Nothing coming up.",
  },
  {
    id: "next",
    title: "Next Actions",
    path: "/next",
    key: "n",
    icon: NextIcon,
    list: "next",
    emptyText: "Nothing in Next Actions.",
  },
  {
    id: "waiting",
    title: "Waiting",
    path: "/waiting",
    key: "w",
    icon: WaitingIcon,
    list: "waiting",
    emptyText: "Nothing in Waiting.",
  },
  {
    id: "someday",
    title: "Someday",
    path: "/someday",
    key: "s",
    icon: SomedayIcon,
    list: "someday",
    emptyText: "Nothing in Someday.",
  },
  {
    id: "completed",
    title: "Completed",
    path: "/completed",
    key: "c",
    icon: CompletedIcon,
    closed: true,
    emptyText: "Nothing completed yet.",
  },
  {
    id: "dropped",
    title: "Dropped",
    path: "/dropped",
    key: "d",
    icon: DroppedIcon,
    closed: true,
    emptyText: "Nothing dropped.",
  },
];

export const viewById = Object.fromEntries(views.map((v) => [v.id, v])) as Record<ViewName, View>;

// viewForPath returns the view at path, or undefined if there isn't one.
export function viewForPath(path: string): View | undefined {
  return views.find((v) => v.path === path);
}
