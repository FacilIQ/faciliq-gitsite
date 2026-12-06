// TinyMCE 6 core first, then what registers on it (evaluation follows import order).
import tinymce from 'tinymce/tinymce'
import 'tinymce/models/dom'
import 'tinymce/themes/silver'
import 'tinymce/icons/default'
import 'tinymce/plugins/lists'
import 'tinymce/plugins/table'
import 'tinymce/plugins/code'
import 'tinymce/plugins/fullscreen'
import 'tinymce/plugins/link'
import 'tinymce/plugins/image'
import 'tinymce/skins/ui/oxide/skin.min.css'
import contentUi from 'tinymce/skins/ui/oxide/content.min.css?inline'
import contentDefault from 'tinymce/skins/content/default/content.min.css?inline'

export { tinymce, contentUi, contentDefault }
