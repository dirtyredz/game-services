package com.dirtyredz.gameservices.accounts

class PlayerSave(
    val best: Int,
    val progress: Long? = null,
    val name: String? = null,
    val picture: Int? = null,
    val clearName: Boolean = false,
    val clearPicture: Boolean = false
) {
    internal fun fields(game: String, child: Boolean): Fields {
        require(best >= 0 && (picture == null || picture in 0..17))
        require(!(clearName && name != null) && !(clearPicture && picture != null))
        val data = mutableMapOf<String, Any?>("rules" to 1)
        when (game) {
            "star-sling" -> data["best"] = best.coerceAtMost(9999)

            "math-hyperdrive" -> {
                require(best <= 6 && progress != null && progress in 0L..9007199254740991L)
                data["best"] = best
                data["progress"] = progress
            }

            else -> throw AccountUnavailable()
        }
        if (!child && (name != null || clearName)) data["name"] = name
        if (picture != null || clearPicture) data["picture"] = picture
        return data
    }
}

class Profile internal constructor(
    val id: String,
    val name: String?,
    val picture: Int?,
    val revision: Long,
    val rules: Int,
    val best: Int,
    val progress: Long,
    val saved: Long
)
class Preview internal constructor(
    val current: Profile?,
    val best: Int,
    val progress: Long,
    val pictureConflict: Boolean
)
class Pending internal constructor(val localId: String, val operation: String, val profile: String?)
data class Receipt(val operation: String, val profile: String, val revision: Long, val saved: Long)
class SaveStatus internal constructor(val localId: String, val pending: Pending?, val receipt: Receipt?)

internal fun Fields.pending(localId: String) = Pending(localId, string("operation"), get("profile") as? String)
internal fun Fields.receipt() = Receipt(string("operation"), string("profile"), number("revision"), number("saved"))
internal fun Fields.profile() = Profile(
    string("id"),
    get("name") as? String,
    get("picture") as? Int,
    number("revision"),
    number("rules").toInt(),
    number("best").toInt(),
    number("progress"),
    number("saved")
)
