# github-actions-cache-cleaner

リポジトリ内のGitHub Actionsのキャッシュが合計7GiBを超えると、最後に使われた日時が古い順に削除します。
7GiBちょうどなら削除しません。

## 削除の範囲

[キャッシュ削除API](https://docs.github.com/en/rest/actions/cache#delete-github-actions-caches-for-a-repository-using-a-cache-key)にはキーだけを指定します。同じキーのキャッシュは、ブランチやPRをまたいでまとめて削除されます。

[削除処理](src/clean-cache.ts)は、同じキーのキャッシュを合算して残りの容量を計算します。
異なるブランチでキャッシュを個別に残したい場合は、キーも分けてください。

1回の実行で調べる候補は最大40件です。削除済みのキーを読み飛ばした場合も数えるため、実行後に7GiBを超えていることがあります。

## 使い方

削除には`actions: write`が必要です。
例で指定した`v0.0.97`は同じキーの容量を1件分しか引かないため、必要以上に削除する場合があります。
この例では毎日21時（UTC）に実行します。手動でも実行できます。
プッシュ時にも実行する場合は、[このリポジトリの例](.github/workflows/github-actions-cache-cleaner.yml)のように`push`を追加します。

```yaml
on:
  schedule:
    - cron: "0 21 * * *"
  workflow_dispatch:

permissions:
  actions: write

jobs:
  clean:
    runs-on: ubuntu-latest
    steps:
      - uses: dev-hato/github-actions-cache-cleaner@88d68a261462dd5f6f6632adec3fa5cf5466c865 # v0.0.97
        with:
          github-token: ${{ secrets.GITHUB_TOKEN }}
```

## 引数

|    引数名    |        説明        | 必須 |
| :----------: | :----------------: | :--: |
| github-token | GitHubのトークン。 |  O   |

## 開発

[pre-commit](https://pre-commit.com/)の導入後、リポジトリのルートで`pre-commit install`を実行します。
コミット時に[Gitleaks](.pre-commit-config.yaml)が認証情報の混入を検査します。

[READMEの生成処理](.github/workflows/update-readme.yml)は[テンプレート](README.template.md)に[アクション定義](action.yml)の説明と引数表を差し込みます。
[ビルドスクリプト](scripts/update_dist/update_dist/build.sh)で配布ファイルを再生成し、`node --test`で削除の境界条件を検証できます。
