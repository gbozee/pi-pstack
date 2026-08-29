import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { applyTodoAction, loadTodos, todoFile } from "../src/todos.ts";

test("todo actions persist add, update, list, and clear", async () => {
	const cwd = await mkdtemp(join(tmpdir(), "pi-pstack-todo-"));
	const added = await applyTodoAction(cwd, { action: "add", text: "trace behavior" });
	assert.equal(added.length, 1);
	assert.match(added[0].id, /^phase-[0-9a-f-]{36}$/);
	await applyTodoAction(cwd, { action: "update", id: added[0].id, status: "done" });
	assert.equal((await loadTodos(cwd))[0].status, "done");
	assert.ok(Array.isArray(JSON.parse(await readFile(todoFile(cwd), "utf8"))));
	assert.deepEqual(await applyTodoAction(cwd, { action: "clear" }), []);
});

test("concurrent todo read-modify-write operations are serialized without lost updates", async () => {
	const cwd = await mkdtemp(join(tmpdir(), "pi-pstack-todo-race-"));
	await Promise.all(Array.from({ length: 40 }, (_, index) => applyTodoAction(cwd, { action: "add", text: `phase ${index}` })));
	const todos = await loadTodos(cwd);
	assert.equal(todos.length, 40);
	assert.equal(new Set(todos.map((todo) => todo.id)).size, 40);
	assert.equal(new Set(todos.map((todo) => todo.text)).size, 40);
});
