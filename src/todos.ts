import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { withFileMutationQueue } from "@earendil-works/pi-coding-agent";

export type TodoStatus = "pending" | "in-progress" | "done";
export type Todo = { id: string; text: string; status: TodoStatus };
export type TodoAction =
	| { action: "list" }
	| { action: "add"; id?: string; text: string; status?: TodoStatus }
	| { action: "update"; id: string; text?: string; status?: TodoStatus }
	| { action: "clear" };

export const todoFile = (cwd: string) => join(cwd, ".pi-pstack", "todo.json");

export async function loadTodos(cwd: string): Promise<Todo[]> {
	try {
		const value: unknown = JSON.parse(await readFile(todoFile(cwd), "utf8"));
		return Array.isArray(value) ? value.filter((item): item is Todo => !!item && typeof item.id === "string" && typeof item.text === "string" && ["pending", "in-progress", "done"].includes(item.status)) : [];
	} catch {
		return [];
	}
}

async function saveTodos(cwd: string, todos: Todo[]): Promise<void> {
	const directory = join(cwd, ".pi-pstack");
	await mkdir(directory, { recursive: true });
	const path = todoFile(cwd);
	const temporary = `${path}.${process.pid}.${Date.now()}.${randomUUID()}.tmp`;
	await writeFile(temporary, `${JSON.stringify(todos, null, 2)}\n`, { mode: 0o600 });
	await rename(temporary, path);
}

function generatedId(todos: readonly Todo[]): string {
	let id: string;
	do id = `phase-${randomUUID()}`;
	while (todos.some((todo) => todo.id === id));
	return id;
}

export async function applyTodoAction(cwd: string, action: TodoAction): Promise<Todo[]> {
	return withFileMutationQueue(todoFile(cwd), async () => {
		let todos = await loadTodos(cwd);
		if (action.action === "add") {
			const id = action.id ?? generatedId(todos);
			if (todos.some((todo) => todo.id === id)) throw new Error(`todo already exists: ${id}`);
			todos.push({ id, text: action.text, status: action.status ?? "pending" });
			await saveTodos(cwd, todos);
		} else if (action.action === "update") {
			const index = todos.findIndex((todo) => todo.id === action.id);
			if (index < 0) throw new Error(`todo not found: ${action.id}`);
			todos[index] = { ...todos[index], ...(action.text ? { text: action.text } : {}), ...(action.status ? { status: action.status } : {}) };
			await saveTodos(cwd, todos);
		} else if (action.action === "clear") {
			todos = [];
			await saveTodos(cwd, todos);
		}
		return todos;
	});
}
