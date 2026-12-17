package kr.ac.hs.lmsnotifier;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.fail;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.BeforeClass;
import org.junit.Test;

/**
 * LocalDbSql(문장 분할·읽기 가드·바뀐 테이블·마이그레이션 정렬·계정 파일 이름)을 공용 사례로 확인한다.
 * 같은 tests/fixtures/local_db/sql_cases.json 을 TS(tests/test_local_db.mjs)도 읽는다 → 두 구현이 같은 규칙.
 */
public class LocalDbUtilsTest {
    private static JSONObject cases;

    @BeforeClass
    public static void load() throws Exception {
        File dir = new File(System.getProperty("user.dir")).getAbsoluteFile();
        File f = null;
        while (dir != null) {
            File c = new File(dir, "tests/fixtures/local_db/sql_cases.json");
            if (c.isFile()) {
                f = c;
                break;
            }
            dir = dir.getParentFile();
        }
        assertNotNull("tests/fixtures/local_db/sql_cases.json 을 찾지 못함", f);
        cases = new JSONObject(new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8));
    }

    private static List<String> strings(JSONArray a) throws Exception {
        List<String> out = new ArrayList<>();
        for (int i = 0; i < a.length(); i++) out.add(a.getString(i));
        return out;
    }

    @Test
    public void splitStatements() throws Exception {
        JSONArray list = cases.getJSONArray("split");
        for (int i = 0; i < list.length(); i++) {
            JSONObject c = list.getJSONObject(i);
            assertEquals(c.getString("sql"), strings(c.getJSONArray("expected")), LocalDbSql.splitStatements(c.getString("sql")));
        }
    }

    @Test
    public void readOnlyGuard() throws Exception {
        JSONArray list = cases.getJSONArray("readOnly");
        for (int i = 0; i < list.length(); i++) {
            JSONObject c = list.getJSONObject(i);
            assertEquals(c.getString("sql"), c.getBoolean("expected"), LocalDbSql.isReadOnlySql(c.getString("sql")));
        }
        assertEquals(false, LocalDbSql.isReadOnlySql(null));
    }

    @Test
    public void mutatedTables() throws Exception {
        JSONArray list = cases.getJSONArray("mutated");
        for (int i = 0; i < list.length(); i++) {
            JSONObject c = list.getJSONObject(i);
            List<String> stmts = strings(c.getJSONArray("statements"));
            assertEquals(stmts.toString(), strings(c.getJSONArray("expected")), LocalDbSql.extractMutatedTables(stmts));
        }
    }

    @Test
    public void batchStatements() throws Exception {
        JSONArray list = cases.getJSONArray("batchOk");
        for (int i = 0; i < list.length(); i++) {
            JSONObject c = list.getJSONObject(i);
            assertEquals(c.getString("sql"), c.getBoolean("ok"), LocalDbSql.batchStatementError(c.getString("sql")) == null);
        }
    }

    @Test
    public void migrationSort() throws Exception {
        JSONArray list = cases.getJSONArray("migrationSort");
        for (int i = 0; i < list.length(); i++) {
            JSONObject c = list.getJSONObject(i);
            String[] names = strings(c.getJSONArray("names")).toArray(new String[0]);
            if (c.optBoolean("error", false)) {
                try {
                    LocalDbSql.sortMigrationNames(names);
                    fail("오류가 나야 함: " + Arrays.toString(names));
                } catch (IllegalStateException expected) {
                    // 번호가 이어지지 않음
                }
            } else {
                assertEquals(strings(c.getJSONArray("expected")), LocalDbSql.sortMigrationNames(names));
            }
        }
        assertEquals(1, LocalDbSql.migrationVersion("001_init.sql"));
        assertEquals(-1, LocalDbSql.migrationVersion("init.sql"));
    }

    @Test
    public void realMigrationsFolderIsValid() throws Exception {
        // 저장소의 실제 원본 폴더도 규칙을 지키는지 (Gradle copyDbMigrations가 이 폴더를 assets에 넣음)
        File dir = new File(System.getProperty("user.dir")).getAbsoluteFile();
        File mig = null;
        while (dir != null) {
            File c = new File(dir, "src/db/migrations");
            if (c.isDirectory()) {
                mig = c;
                break;
            }
            dir = dir.getParentFile();
        }
        assertNotNull(mig);
        List<String> sorted = LocalDbSql.sortMigrationNames(mig.list());
        assertEquals("001_init.sql", sorted.get(0));
    }

    @Test
    public void accountFiles() throws Exception {
        JSONArray files = cases.getJSONArray("accountFile");
        for (int i = 0; i < files.length(); i++) {
            JSONObject c = files.getJSONObject(i);
            assertEquals(c.getString("expected"), LocalDbSql.accountFileName(c.getString("account"), c.getInt("index")));
        }
        JSONArray hashes = cases.getJSONArray("accountHash");
        for (int i = 0; i < hashes.length(); i++) {
            JSONObject c = hashes.getJSONObject(i);
            assertEquals(c.getString("expected"), LocalDbSql.accountHash(c.getString("userId")));
        }
        JSONArray valid = cases.getJSONArray("validAccount");
        for (int i = 0; i < valid.length(); i++) {
            JSONObject c = valid.getJSONObject(i);
            assertEquals(c.getString("account"), c.getBoolean("expected"), LocalDbSql.isValidAccount(c.getString("account")));
        }
        assertEquals(false, LocalDbSql.isValidAccount(null));
        try {
            LocalDbSql.accountHash("  ");
            fail("빈 아이디는 오류");
        } catch (IllegalArgumentException expected) {
            // 비어 있음
        }
    }

    @Test
    public void unknownStatementGivesNullTable() throws Exception {
        assertNull(LocalDbSql.extractMutatedTable("CREATE TRIGGER t AFTER INSERT ON x BEGIN SELECT 1; END"));
        assertEquals("rc_todo", LocalDbSql.extractMutatedTable("insert or ignore into RC_TODO (item_id) values (?)"));
    }
}
